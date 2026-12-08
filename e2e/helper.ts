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
import type { DayRangeInput, StudyCounts } from "../src/lib/scheduling.ts";
import type { Router } from "../src/server/rpc.ts";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/utils/date.ts";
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

/**
 * A card to create, on `bookmarkId` or else a made-up bookmark. Its `ratings`
 * are made now, in order, and then it's put in `state`, due `due` milliseconds
 * from now unless it's new. Without a `state`, it stays where its ratings leave
 * it.
 */
type CardSetup = { bookmarkId?: string; ratings?: readonly Grade[] } & (
  | { state?: typeof State.New }
  | { state: Exclude<State, typeof State.New>; due: number }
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
        missingCount > 0
          ? (await addBookmarks(rpc, missingCount)).bookmarkIds
          : [];
      const bookmarkIds = cards.map(
        (card) => card.bookmarkId ?? madeUpIds.shift()!,
      );
      const { created } = await rpc.cards.createCards({
        deckId,
        bookmarkIds,
      });
      const cardIds = created.map((card) => card.id);
      for (const [i, card] of cards.entries()) {
        for (const rating of card.ratings ?? []) {
          await rpc.cards.rateCard({
            id: cardIds[i],
            rating,
            dayRange: createDayRange(),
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

/** A card to import with its past `reviews` */
type HistoryCardSetup = {
  reviews: { rating: Grade; reviewedAt: string }[];
};

/** Add a card to the deck for each of `cards`, in order, with its past reviews */
export async function addCardsWithHistory(
  rpc: TestRpcClient,
  {
    deckId,
    dayStart,
    cards,
  }: { deckId: string; dayStart: string; cards: HistoryCardSetup[] },
) {
  return await test.step(
    `Add ${cards.length} cards with history`,
    async () => {
      const { bookmarkIds } = await addBookmarks(rpc, cards.length);
      const { created } = await rpc.cards.importCards({
        deckId,
        dayStart,
        items: cards.map((card, i) => ({
          bookmarkId: bookmarkIds[i],
          reviews: card.reviews,
        })),
      });
      return { cardIds: created.map((card) => card.id) };
    },
    { box: true },
  );
}

/**
 * Add a new video with `count` bookmarks, one per caption row. Each value names
 * its field and the video, such as `title-<key>` or `text-<key>-0`, so values
 * don't repeat across videos. Row `i` runs from `i + 1` to `i + 2` seconds, so
 * no line's time is a default 0.
 */
export async function addBookmarks(rpc: TestRpcClient, count: number) {
  return await test.step(
    `Add ${count} bookmarks`,
    async () => {
      const key = uid();
      const youtubeId = `cards-${key}`;
      const title = `title-${key}`;
      const channelName = `channel-${key}`;
      const bookmarks = Array.from({ length: count }, (_, i) => ({
        id: crypto.randomUUID(),
        text: `text-${key}-${i}`,
        translation: `translation-${key}-${i}`,
        captionIdx: i,
      }));
      const { videoId } = await rpc.videos.importVideo({
        video: {
          youtubeId,
          title,
          channelName,
          ...DEFAULT_TRACK_FIELDS,
        },
        captions: bookmarks.map((bookmark, i) => ({
          idx: i,
          begin: i + 1,
          end: i + 2,
          text1: `row-${i} ${bookmark.text}`,
          text2: `row-${i}`,
        })),
        bookmarks,
      });
      const bookmarkIds = bookmarks.map((bookmark) => bookmark.id);
      return { videoId, youtubeId, title, channelName, bookmarkIds, bookmarks };
    },
    { box: true },
  );
}

/**
 * A new video to import, with a one-second caption row for each `[text1, text2]`
 * pair in `rows`
 */
export function createVideoData(rows: [string, string][]) {
  return {
    video: { youtubeId: `video-${uid()}`, title: "V", ...DEFAULT_TRACK_FIELDS },
    captions: rows.map(([text1, text2], idx) => ({
      idx,
      begin: idx,
      end: idx + 1,
      text1,
      text2,
    })),
  };
}

/** Study a deck on one day, `dayRange`, which defaults to a day that started an hour ago */
export function createStudyHelper(
  rpc: TestRpcClient,
  {
    deckId,
    dayRange = createDayRange(),
  }: { deckId: string; dayRange?: DayRangeInput },
) {
  const getCard = (cardId: string) =>
    test.step(
      "Get the card",
      async () => {
        const { items } = await rpc.cards.listCards({ deckId });
        return items.find((card) => card.id === cardId)!;
      },
      { box: true },
    );
  return {
    getQueue: () =>
      test.step(
        "Get the study queue",
        () => rpc.cards.getStudyQueue({ deckId, dayRange }),
        { box: true },
      ),
    rate: (cardId: string, rating: Grade) =>
      test.step(
        "Rate a card",
        () => rpc.cards.rateCard({ id: cardId, rating, dayRange }),
        { box: true },
      ),
    getCard,
    getCardSnapshot: (cardId: string) =>
      test.step(
        "Get the card and its review logs",
        async () => ({
          card: await getCard(cardId),
          logs: await getServerReviewLogs(cardId),
        }),
        { box: true },
      ),
    undo: (cardId: string) =>
      test.step(
        "Undo the last rating",
        () => rpc.cards.undoRating({ id: cardId, dayRange }),
        { box: true },
      ),
  };
}

/** A day range whose start and end are `startHours` and `endHours` from now, by default a day that started an hour ago */
export function createDayRange({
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

/** A time that gives itself, or a time after it, as an ISO string */
export function createTimeHelper(iso: string) {
  const time = Date.parse(iso);
  return {
    add: ({
      days = 0,
      hours = 0,
      minutes = 0,
    }: {
      days?: number;
      hours?: number;
      minutes?: number;
    } = {}) =>
      new Date(
        time + days * DAY_MS + hours * HOUR_MS + minutes * MINUTE_MS,
      ).toISOString(),
  };
}

/**
 * Register a new user, which logs the page in, and return a client that calls
 * the server as that user
 */
export async function registerUser(page: Page) {
  const rpc = createRpcClient(page.request);
  await rpc.auth.register({
    username: `user-${uid()}`,
    password: "testpassword",
  });
  return rpc;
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
export async function expectStudyCounts(
  scope: Page | Locator,
  counts: StudyCounts,
) {
  await test.step(
    `Expect review counts ${counts.new} ${counts.learning} ${counts.review}`,
    async () => {
      await expect(
        scope.getByTestId("study-counts").locator("span"),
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
