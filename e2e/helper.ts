import { exec } from "node:child_process";
import { globSync, statSync } from "node:fs";
import { promisify } from "node:util";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test as baseTest,
} from "@playwright/test";
import type { Grade, State } from "ts-fsrs";
import type { DayRangeInput, ReviewCounts } from "../src/lib/scheduling.ts";
import type { Router } from "../src/server/rpc.ts";
import { DAY_MS, HOUR_MS } from "../src/utils/date.ts";
import { mockYouTubePlayer } from "./youtube-player-mock.ts";

export const execAsync = promisify(exec);

/**
 * The `test` for specs that open web app pages. Every logged-in page loads the
 * YouTube player API, so each test gets the mock player, even without `player`.
 */
export const test = baseTest.extend<{
  player: Awaited<ReturnType<typeof mockYouTubePlayer>>;
}>({
  player: [
    async ({ page }, use) => {
      await use(await mockYouTubePlayer(page));
    },
    { auto: true },
  ],
});

/** A typed client for the server's routes, from `createRpcClient` */
export type TestRpcClient = RouterClient<Router>;

/**
 * The `test` for specs that only call the server. Its `rpc` calls through the
 * `request` fixture, which doesn't share a page's login, so specs that open
 * pages use `createRpcClient(page.request)` instead.
 */
export const rpcTest = baseTest.extend<{ rpc: TestRpcClient }>({
  rpc: async ({ request }, use) => {
    await use(createRpcClient(request));
  },
});

/**
 * Billlie's "cloud palace", which has manual ko and en subtitles. It is in both
 * the YouTube fixtures (`scripts/youtube-json`) and the server seed
 * (`scripts/db-seed-json`, owned by the "dev" user), so a test can open it in
 * the extension and pull it from the server.
 */
export const SEED_YOUTUBE_ID = "7GU_VQfgMT0";

/** A second video in both the YouTube fixtures and the server seed */
export const OTHER_YOUTUBE_ID = "DtK-CkwNHSY";

// Write to miniflare's D1 sqlite file directly instead of going through
// wrangler CLI (0.15s vs 2s per call). WAL mode lets this run alongside the
// dev server, but writers still take turns, so `.timeout` waits out a write
// the server is still finishing instead of failing with "database is locked".
// The timeout is only an upper bound; sqlite3 proceeds as soon as the lock frees.
export async function setupDb(options: { seed?: boolean } = {}) {
  const sql = options.seed
    ? "scripts/db-clear.sql scripts/db-seed.sql"
    : "scripts/db-clear.sql";
  await execAsync(`cat ${sql} | sqlite3 -cmd ".timeout 5000" ${findDbPath()}`);
}

/** Simulate a push from another device, which leaves a new edit time on the server. */
export async function editOnServer(youtubeId: string) {
  await runSql(`
    UPDATE videos SET edited_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE youtube_id = '${youtubeId}'
  `);
}

/** Set when a server video's content was last edited, leaving updated_at as is. */
export async function setServerEditedAt(youtubeId: string, editedAt: string) {
  await runSql(`
    UPDATE videos SET edited_at = '${editedAt}'
    WHERE youtube_id = '${youtubeId}'
  `);
}

/** Remove a server video's bookmarks, as for a video imported without any. */
export async function clearServerBookmarks(youtubeId: string) {
  await runSql(`
    DELETE FROM bookmarks
    WHERE video_id = (SELECT id FROM videos WHERE youtube_id = '${youtubeId}')
  `);
}

/** A card's review logs on the server, oldest first, which no route returns */
export async function getServerReviewLogs(cardId: string) {
  const { stdout } = await execAsync(
    `sqlite3 -json -cmd ".timeout 5000" ${findDbPath()} "
      SELECT rating, reviewed_at, state, due, state_after, due_after
      FROM review_logs WHERE card_id = '${cardId}' ORDER BY reviewed_at
    "`,
  );
  // sqlite3 prints nothing for no rows
  return JSON.parse(stdout || "[]");
}

/** Put a card in a state and due time that reviews would take days to reach */
async function setServerCardState(
  cardId: string,
  { state, due }: { state: State; due: string },
) {
  await runSql(`
    UPDATE cards SET state = ${state}, due = '${due}' WHERE id = '${cardId}'
  `);
}

async function runSql(sql: string) {
  await execAsync(`sqlite3 -cmd ".timeout 5000" ${findDbPath()} "${sql}"`);
}

function findDbPath() {
  return globSync(
    ".wrangler/state/e2e/v3/d1/miniflare-D1DatabaseObject/*.sqlite",
  ).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

/**
 * Create a typed client for the server's routes, such as
 * `rpc.decks.createDeck({ name })`. The request context keeps the session
 * cookie from `auth.register` or `auth.login`, and `page.request` shares the
 * page's login. A failed call throws `ORPCError` with the route's error code.
 */
export function createRpcClient(
  request: APIRequestContext,
  options: { token?: string } = {},
): TestRpcClient {
  const link = new RPCLink({
    // Only the path reaches `request.fetch`, which resolves it against the `baseURL`
    url: "http://localhost/api",
    fetch: async (fetchRequest) => {
      const url = new URL(fetchRequest.url);
      const headers = Object.fromEntries(fetchRequest.headers);
      if (options.token) {
        headers.authorization = `Bearer ${options.token}`;
      }
      const response = await request.fetch(url.pathname + url.search, {
        method: fetchRequest.method,
        headers,
        data: Buffer.from(await fetchRequest.arrayBuffer()),
      });
      return new Response(await response.text(), {
        status: response.status(),
        headers: response.headers(),
      });
    },
  });
  return wrapInSteps(createORPCClient(link), []);
}

/**
 * Wrap each procedure call in a boxed `test.step` named by its path, so traces
 * show one step per call. A boxed step reports its caller from the async stack,
 * which an `RPCLink` interceptor no longer has, because oRPC's calls in between
 * don't `await`.
 */
function wrapInSteps<T extends object>(client: T, path: string[]): T {
  return new Proxy(client, {
    get: (target, key) => {
      const value = Reflect.get(target, key);
      return typeof key === "string" && typeof value === "function"
        ? wrapInSteps(value, [...path, key])
        : value;
    },
    // Without `await`, the stack loses the caller
    apply: async (target, thisArg, args) =>
      await test.step(
        `Call ${path.join("/")}`,
        () => Reflect.apply(target as Function, thisArg, args),
        { box: true },
      ),
  });
}

/** The first `limit` bookmarks of the user's video with `youtubeId` */
export async function getVideoBookmarks(
  rpc: TestRpcClient,
  { youtubeId, limit }: { youtubeId: string; limit: number },
) {
  return await test.step(
    `Get the bookmarks of video ${youtubeId}`,
    async () => {
      const videos = await rpc.videos.listVideos({});
      const video = videos.items.find((item) => item.youtubeId === youtubeId)!;
      const { items } = await rpc.bookmarks.listBookmarks({
        videoId: video.id,
        limit,
      });
      return items;
    },
    { box: true },
  );
}

/**
 * A card to create, on `bookmarkId` or else a made-up bookmark. Its `history`
 * is imported as reviews made a day apart from 10 days ago, and its `ratings`
 * are made now, in order. Then it's put in `state`, due `due` milliseconds from
 * now unless it's new, or else left in the state its reviews give it.
 */
type CardSetup = {
  bookmarkId?: string;
  history?: Grade[];
  ratings?: Grade[];
} & (
  | { state: typeof State.New }
  | { state: Exclude<State, typeof State.New>; due: number }
  | { history: Grade[]; state?: undefined }
);

/** Add a card to the deck for each of `cards`, in order */
export async function addCards(
  rpc: TestRpcClient,
  { deckId, cards }: { deckId: string; cards: CardSetup[] },
) {
  return await test.step(
    `Add ${cards.length} cards`,
    async () => {
      const missingCount = cards.filter((card) => !card.bookmarkId).length;
      const madeUpIds =
        missingCount > 0 ? await addBookmarks(rpc, missingCount) : [];
      const bookmarkIds = cards.map(
        (card) => card.bookmarkId ?? madeUpIds.shift()!,
      );
      const cardIdsByBookmark = new Map<string, string>();
      const created = bookmarkIds.filter((_, i) => !cards[i].history);
      if (created.length > 0) {
        const result = await rpc.cards.createCards({
          deckId,
          bookmarkIds: created,
        });
        for (const card of result.created) {
          cardIdsByBookmark.set(card.bookmarkId, card.id);
        }
      }
      const imported = cards.flatMap((card, i) =>
        card.history
          ? [{ bookmarkId: bookmarkIds[i], history: card.history }]
          : [],
      );
      if (imported.length > 0) {
        const start = Date.now() - 10 * DAY_MS;
        const result = await rpc.cards.importCards({
          deckId,
          dayStart: createRangeFromNow().start,
          items: imported.map(({ bookmarkId, history }) => ({
            bookmarkId,
            reviews: history.map((rating, day) => ({
              rating,
              reviewedAt: new Date(start + day * DAY_MS).toISOString(),
            })),
          })),
        });
        for (const card of result.created) {
          cardIdsByBookmark.set(card.bookmarkId, card.id);
        }
      }
      const cardIds = bookmarkIds.map((id) => cardIdsByBookmark.get(id)!);
      for (const [i, card] of cards.entries()) {
        for (const rating of card.ratings ?? []) {
          await rpc.cards.rateCard({
            id: cardIds[i],
            rating,
            dayRange: createRangeFromNow(),
          });
        }
        if ("due" in card) {
          await setServerCardState(cardIds[i], {
            state: card.state,
            due: new Date(Date.now() + card.due).toISOString(),
          });
        }
      }
      return { bookmarkIds, cardIds };
    },
    { box: true },
  );
}

/** Add `count` bookmarks on a new video and return their ids */
export async function addBookmarks(
  rpc: TestRpcClient,
  count: number,
): Promise<string[]> {
  return await test.step(
    `Add ${count} bookmarks`,
    async () => {
      const ids = Array.from({ length: count }, () => crypto.randomUUID());
      await rpc.videos.importVideo({
        video: {
          youtubeId: `cards-${uid()}`,
          title: "V",
          ...DEFAULT_TRACK_FIELDS,
        },
        captions: ids.map((_, i) => ({
          idx: i,
          begin: i,
          end: i + 1,
          text1: `단어${i}`,
          text2: `word${i}`,
        })),
        bookmarks: ids.map((id, i) => ({
          id,
          text: `단어${i}`,
          captionIdx: i,
        })),
      });
      return ids;
    },
    { box: true },
  );
}

/** Get the deck's queue for `dayRange`, which defaults to a day around now */
export async function getQueue(
  rpc: TestRpcClient,
  {
    deckId,
    dayRange = createRangeFromNow(),
  }: { deckId: string; dayRange?: DayRangeInput },
) {
  return await test.step(
    "Get the queue",
    async () => await rpc.cards.getQueue({ deckId, dayRange }),
    { box: true },
  );
}

/** The days from a card's last review to its due time */
export function getIntervalDays(card: {
  due: string;
  lastReview: string | null;
}) {
  return (Date.parse(card.due) - Date.parse(card.lastReview!)) / DAY_MS;
}

/** A range between two times relative to now, in hours, by default a day that started an hour ago */
export function createRangeFromNow({
  startHours = -1,
  endHours = 23,
}: {
  startHours?: number;
  endHours?: number;
} = {}): DayRangeInput {
  const toTime = (hours: number) =>
    new Date(Date.now() + hours * HOUR_MS).toISOString();
  return { start: toTime(startHours), end: toTime(endHours) };
}

/** Log in as a seed user (requires setupDb({ seed: true }) beforehand). */
export async function login(page: Page, options?: { username?: string }) {
  await test.step(
    "Log in",
    async () => {
      await page.goto("/login");
      await page.getByPlaceholder("Username").fill(options?.username ?? "dev");
      await page.getByPlaceholder("Password").fill("devpassword");
      await page.getByRole("button", { name: "Login" }).click();
      await expect(page).toHaveURL("/");
    },
    { box: true },
  );
}

/** Pull a server video to this device from its sync badge in the video list. */
export async function pullVideo(page: Page, youtubeId: string) {
  await test.step(
    "Pull video",
    async () => {
      const badge = page
        .getByTestId(`video-card-${youtubeId}`)
        .getByTestId("video-sync-badge");
      await badge.click();
      await expect(badge).toHaveAttribute("data-sync-status", "synced");
    },
    { box: true },
  );
}

/** Distance in pixels between a caption row's center and its list's center. */
export function getOffsetFromListCenter(row: Locator): Promise<number> {
  return row.evaluate((element) => {
    const list = element
      .closest("[data-testid='caption-list']")!
      .getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return Math.abs(rect.top + rect.height / 2 - (list.top + list.height / 2));
  });
}

/** Assert the New, Learning, and Review counts shown within `scope`. */
export async function expectReviewCounts(
  scope: Page | Locator,
  counts: ReviewCounts,
) {
  await test.step(
    `Expect review counts ${counts.new} ${counts.learning} ${counts.review}`,
    async () => {
      await expect(
        scope.getByTestId("review-counts").locator("span"),
      ).toHaveText([
        String(counts.new),
        String(counts.learning),
        String(counts.review),
      ]);
    },
    { box: true },
  );
}

/** Log elapsed checkpoints while investigating E2E timing. */
export function createCheckpoint(): (label: string) => void {
  const startedAt = performance.now();
  return (label) => {
    console.log(`[${Math.round(performance.now() - startedAt)}ms] ${label}`);
  };
}

/** A random suffix that keeps test usernames and YouTube ids unique */
export const uid = () => Math.random().toString(36).slice(2);

/** The caption track fields a test video needs, for a ko and en video */
export const DEFAULT_TRACK_FIELDS = {
  vssId1: ".ko",
  vssId2: ".en",
};
