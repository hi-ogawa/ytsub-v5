import { exec } from "node:child_process";
import { globSync, statSync } from "node:fs";
import { promisify } from "node:util";
import { expect, type Locator, type Page, test } from "@playwright/test";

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

async function runSql(sql: string) {
  await execAsync(`sqlite3 -cmd ".timeout 5000" ${findDbPath()} "${sql}"`);
}

function findDbPath() {
  return globSync(
    ".wrangler/state/e2e/v3/d1/miniflare-D1DatabaseObject/*.sqlite",
  ).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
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
 * Serve a paused IFrame API player of a 600s video, whose time a test sets
 * and whose constructor options it reads.
 */
export async function fakeYouTubePlayer(page: Page) {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
        window.YT = {
          Player: class {
            constructor(element, options) {
              window.fakePlayerVars = options.playerVars;
              setTimeout(() => options.events.onReady());
            }
            getPlayerState() { return 2; }
            getCurrentTime() { return window.fakePlayerTime ?? 0; }
            getDuration() { return 600; }
            playVideo() {}
            pauseVideo() {}
            seekTo() {}
            addEventListener() {}
            removeEventListener() {}
            destroy() {}
          },
        };
        window.onYouTubeIframeAPIReady();
      `,
    }),
  );
}

export async function setFakePlayerTime(page: Page, time: number) {
  await page.waitForFunction(() => "fakePlayerVars" in window);
  await page.evaluate((time) => {
    Object.assign(window, { fakePlayerTime: time });
  }, time);
}

export async function getFakePlayerVars(page: Page): Promise<unknown> {
  await page.waitForFunction(() => "fakePlayerVars" in window);
  return page.evaluate(() => Reflect.get(window, "fakePlayerVars"));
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
