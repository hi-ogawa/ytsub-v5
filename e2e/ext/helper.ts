import path from "node:path";
import {
  test as baseTest,
  chromium,
  expect,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  createRpcClient,
  mockYouTubeThumbnails,
  type TestRpcClient,
  uid,
} from "../helper";
import { mockYouTube } from "./youtube-mock";

/** The e2e server, which the extension calls once `serverUrl` in its storage points to it */
export const SERVER_URL = `http://localhost:${process.env.E2E_PORT}`;

/**
 * The `test` for extension specs, which runs the built extension in its own
 * browser context. Its `rpc` calls through the `request` fixture, which doesn't
 * share the extension's cookies, so the extension stays logged out until the
 * test signs in through its UI. The setup follows
 * https://playwright.dev/docs/chrome-extensions.
 */
export const test = baseTest.extend<{
  /** Whether the context serves YouTube from `mockYouTube`, which tests against real YouTube turn off */
  mockYouTube: boolean;
  context: BrowserContext;
  extensionId: string;
  rpc: TestRpcClient;
}>({
  mockYouTube: [true, { option: true }],
  context: async ({ mockYouTube: shouldMockYouTube }, use) => {
    const extensionPath = path.resolve("dist/extension");
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        `--window-size=1380,900`,
      ],
      viewport: {
        width: 1280,
        height: 800,
      },
    });
    if (shouldMockYouTube) {
      await mockYouTube(context);
    }
    await mockYouTubeThumbnails(context);
    // app.html's Google Fonts stylesheet blocks the parser at the classic
    // script after it, so a stalled request leaves the page blank.
    await context.route("https://fonts.googleapis.com/**", (route) =>
      route.fulfill({ contentType: "text/css", body: "" }),
    );
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent("serviceworker");
    }
    await use(serviceWorker.url().split("/")[2]);
  },
  rpc: async ({ request }, use) => {
    await use(createRpcClient(request));
  },
});

/** Navigate to the video list with server URL override */
export async function gotoVideoList(page: Page, extensionId: string) {
  await test.step(
    "Go to bookmarks",
    async () => {
      // surface client errors on playwright cli console
      page.on("console", (message) => {
        if (message.type() === "error") {
          console.log(`[browser:console.error] ${message.text()}`);
        }
      });
      page.on("pageerror", (error) => {
        console.log(`[browser:pageerror] ${error}`);
      });
      page.on("requestfailed", (request) => {
        console.log(
          `[browser:requestfailed] ${request.url()} ${request.failure()?.errorText}`,
        );
      });
      // Override server URL for via chrome.storage.local
      await seedChromeStorage(page.context(), { serverUrl: SERVER_URL });
      await page.goto(`chrome-extension://${extensionId}/app.html`);
    },
    { box: true },
  );
}

/** Seed chrome.storage.local via the extension's service worker */
export async function seedChromeStorage(
  context: BrowserContext,
  data: Record<string, unknown>,
) {
  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) {
    serviceWorker = await context.waitForEvent("serviceworker");
  }
  await serviceWorker.evaluate(
    (items) => chrome.storage.local.set(items),
    data,
  );
}

/**
 * Write video index entries into the extension's IndexedDB from the bookmarks
 * page, then reload it to show them.
 */
export async function seedVideoIndex(page: Page, entries: object[]) {
  await page.evaluate(async (entries) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("zamak");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("videos", "readwrite");
      for (const entry of entries) {
        transaction.objectStore("videos").put(entry);
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  }, entries);
  await page.reload();
}

/** An id for a new video on the mocked YouTube, which serves a generated video for any id */
export function createYouTubeId() {
  return `video-${uid()}`;
}

/**
 * Open a mocked YouTube watch page and wait for the content script. The video
 * gets a new id unless `youtubeId` names one.
 */
export async function openYouTubeTab(
  context: BrowserContext,
  { youtubeId = createYouTubeId() }: { youtubeId?: string } = {},
) {
  return await test.step(
    "Open YouTube tab",
    async () => {
      const ytPage = await context.newPage();
      await ytPage.goto(`https://www.youtube.com/watch?v=${youtubeId}`);
      await expect(ytPage.locator("#zamak-host")).toBeAttached();
      return { ytPage, youtubeId };
    },
    { box: true },
  );
}

/**
 * Open a mocked YouTube watch page with the caption panel showing ko/en tracks.
 * Picking the tracks saves the video's session, so a reload restores it. The
 * video isn't in the video index until it has a bookmark.
 */
export async function openPanelWithTracks(
  context: BrowserContext,
  options: { youtubeId?: string } = {},
) {
  return await test.step(
    "Open caption panel with tracks",
    async () => {
      const { ytPage, youtubeId } = await openYouTubeTab(context, options);
      const host = ytPage.locator("#zamak-host");
      await host.getByTestId("caption-fab").click();
      const selects = host.getByTestId("track-picker").locator("select");
      await selects.nth(0).selectOption(".ko");
      await selects.nth(1).selectOption(".en");
      await expect(host.locator("[data-index='0']")).toBeVisible();
      return { ytPage, host, youtubeId };
    },
    { box: true },
  );
}

interface CaptionSelection {
  index: number;
  start: number;
  end: number;
}

/** Select text in a caption row inside the content script's shadow root */
export async function selectTextInCaption(
  host: Locator,
  { index, start, end }: CaptionSelection,
) {
  await test.step(
    "Select caption text",
    async () => {
      await host
        .locator(`[data-index='${index}'] [data-side='0'] [data-offset]`)
        .first()
        .evaluate(
          (element, { start, end }) => {
            const range = document.createRange();
            range.setStart(element.firstChild!, start);
            range.setEnd(element.firstChild!, end);
            const selection = document.getSelection()!;
            selection.removeAllRanges();
            selection.addRange(range);
          },
          { start, end },
        );
    },
    { box: true },
  );
}

/** Select text in a caption row and create a bookmark */
export async function createBookmarkAt(
  host: Locator,
  selection: CaptionSelection,
) {
  await test.step(
    "Create bookmark",
    async () => {
      await selectTextInCaption(host, selection);
      await host.getByRole("button", { name: "Create bookmark" }).click();
    },
    { box: true },
  );
}

/**
 * Register a new user through `rpc`, whose later calls run as that user, and log
 * in as it through the video list UI
 */
export async function login(page: Page, rpc: TestRpcClient) {
  const username = `ext-${uid()}`;
  await rpc.auth.register({ username, password: "testpassword" });
  await test.step(
    "Log in",
    async () => {
      await page.getByTestId("sign-in").click();
      await page.getByPlaceholder("Username").fill(username);
      await page.getByPlaceholder("Password").fill("testpassword");
      await page.getByTestId("login-submit").click();
      await expect(page.getByTestId("auth-username")).toHaveText(username);
    },
    { box: true },
  );
}
