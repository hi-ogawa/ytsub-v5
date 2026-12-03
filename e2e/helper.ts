import { exec } from "node:child_process";
import { globSync, statSync } from "node:fs";
import { promisify } from "node:util";
import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";

export const execAsync = promisify(exec);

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

async function runSql(sql: string) {
  await execAsync(`sqlite3 -cmd ".timeout 5000" ${findDbPath()} "${sql}"`);
}

function findDbPath() {
  return globSync(
    ".wrangler/state/e2e/v3/d1/miniflare-D1DatabaseObject/*.sqlite",
  ).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

/**
 * Call a server route, such as `videos/listVideos`, and return its result. An
 * error response throws with its status in the message. The request context
 * keeps the session cookie from `auth/register` or `auth/login`, and
 * `page.request` shares the page's login.
 */
export async function callApi(
  request: APIRequestContext,
  path: string,
  input: object = {},
  options: { token?: string } = {},
): Promise<any> {
  // Without `await`, the stack loses the caller, which is all a boxed step reports
  return await test.step(
    `Call ${path}`,
    async () => {
      const response = await request.post(`/api/${path}`, {
        headers: options.token
          ? { Authorization: `Bearer ${options.token}` }
          : {},
        data: { json: input },
      });
      if (!response.ok()) {
        throw new Error(
          `${path}: ${response.status()} ${await response.text()}`,
        );
      }
      return (await response.json()).json;
    },
    { box: true },
  );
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

/**
 * Log in as the seed user, pull the seed video from its sync badge, and open
 * it in the viewer. Requires setupDb({ seed: true }) beforehand.
 */
export async function openPulledVideo(page: Page, youtubeId: string) {
  await test.step(
    "Open pulled video",
    async () => {
      // Keep the YouTube player off the network, which fakeYouTubePlayer
      // replaces for tests that need a player
      await page.route("https://www.youtube.com/**", (route) => route.abort());
      await login(page);
      const card = page.getByTestId(`video-card-${youtubeId}`);
      const badge = card.getByTestId("video-sync-badge");
      await badge.click();
      await expect(badge).toHaveAttribute("data-sync-status", "synced");
      await card.click();
      await expect(page).toHaveURL(`/videos/${youtubeId}`);
    },
    { box: true },
  );
}

/**
 * Serve an IFrame API player of a 210s video, the seed video's length. It
 * waits at its start time until played, as where a browser blocks autoplay.
 */
export async function fakeYouTubePlayer(page: Page) {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
        window.YT = {
          Player: class {
            state = -1;
            constructor(element, options) {
              this.seekTo(options.playerVars?.start ?? 0);
              setTimeout(() => options.events.onReady());
            }
            getPlayerState() { return this.state; }
            getCurrentTime() {
              return this.state === 1
                ? this.time + (Date.now() - this.updatedAt) / 1000
                : this.time;
            }
            getDuration() { return 210; }
            playVideo() {
              this.seekTo(this.getCurrentTime());
              this.state = 1;
            }
            pauseVideo() {
              this.seekTo(this.getCurrentTime());
              this.state = 2;
            }
            seekTo(time) {
              this.time = time;
              this.updatedAt = Date.now();
            }
            destroy() {}
          },
        };
        window.onYouTubeIframeAPIReady();
      `,
    }),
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
  language1: "ko",
  language2: "en",
  vssId1: ".ko",
  vssId2: ".en",
};
