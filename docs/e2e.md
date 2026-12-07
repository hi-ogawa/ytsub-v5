# E2E Tests

The web app and extension e2e tests are two Playwright projects, `app` and `ext`, in `playwright.config.ts`. The tests against real YouTube pages, for subtitle extraction and the extension's study player, have their own config, `playwright.youtube.config.ts`.

```sh
pnpm test-e2e                          # web app and extension
pnpm test-e2e e2e/sync.spec.ts         # one file
pnpm test-e2e --project=app            # one project
E2E_SERVER=dev pnpm test-e2e           # against the dev server
pnpm test-youtube                      # real YouTube pages
```

`pnpm test-e2e` builds the extension into `dist/extension/` with the development key, so it has the id that the server's player page lets frame it, then runs Playwright. Playwright builds the web app and serves it with `vite preview`, so the tests run the worker that ships. Set `E2E_SERVER=dev` to serve the web app with `pnpm dev` instead, which skips the web app build. Both servers persist local state to `.wrangler/state/e2e`, separate from the dev database. Playwright runs one test at a time (`workers: 1`), because the database tests share that state and `setupDb()` clears it.

## Choose Between the Extension and the Web App

[Architecture overview](architecture.md#share-one-ui-across-the-extension-and-the-web-app) lists what each surface can do, which decides where a test can run.

Test the caption panel and the video list in the extension project, `e2e/ext`, because desktop users run them there and bookmarks are created there. These tests need no login or server state unless they sync.

Test the web app for what only it does: login and registration, the server APIs, and the viewer for pulled videos that phones use. These tests need a user in the database. Call `setupDb({ seed: true })` and then `login(page)`, because login needs the seed user. `setupDb()` writes to SQLite directly and takes about 0.15s. The web viewer shows only pulled videos, so call `pullVideo(page, youtubeId)` on the video list before opening one. Every logged-in page loads the YouTube player API, so a spec that opens web app pages imports `test` from `e2e/helper.ts`, which gives each test a mock player and keeps it off `www.youtube.com`. A test that controls the player takes it as the `player` fixture.

The seed videos are the `import.json` files in `scripts/db-seed-json/<id>/`. To add one, build its `payload.json` as the Zamak skill's [Create a video](../skills/zamak/references/tasks/create-video.md) describes, save it there as `import.json` instead of sending it to the server, and run `pnpm db:seed-gen`.

To check a UI change while working on it, run one spec on the surface that shows the change and open its trace, such as `pnpm test-e2e e2e/ext/caption-panel.spec.ts -g "<pattern>"` for the extension or `pnpm test-e2e e2e/video-viewer.spec.ts -g "<pattern>"` for the web app.

## Write Tests

- Keep the structure flat. Don't nest `test.describe`, and call `setupDb()` and `login()` inline in each test.
- Prefer one rich flow test over several thin tests with one assertion each. Each test pays about 500ms of navigation, so combining related assertions saves real time.
- Wrap the body of a helper that performs page actions or calls the server in `test.step(name, fn, { box: true })`. Traces and the HTML report then show the helper as one named step, and a failure points at the spec line that called it rather than a line in the helper.
- Scope selectors to a `data-testid` or a panel container, because text can repeat across the page. For example, the FAB text can match a tab button name. Prefer `getByTestId`, then `getByRole` scoped to a container, then page-wide `getByText`.
- Locate elements and assert UI state through attributes the component exposes, not styling classes, so a restyle users can't see doesn't break a test. Use an ARIA attribute when one describes the state, such as `aria-selected` on a tab or `aria-current` on the playing caption, and a `data-*` attribute otherwise, such as `data-flash` while a bookmark card flashes. When the component lacks the attribute, add it to the component rather than matching a class.

## Test the Extension

Extension tests load `dist/extension/`, which `pnpm test-e2e` builds, into a real Chromium instance. Running `pnpm exec playwright test` directly skips that build. They use their own fixtures in `e2e/ext/helper.ts`:

- The `test` fixture launches Chromium with `--load-extension` and provides `context`, `extensionId`, and `page`.
- `gotoVideoList(page, extensionId)` opens `chrome-extension://<id>/app.html` with the test server URL.
- `seedChromeStorage(context, data)` seeds `chrome.storage.local` through the service worker.
- `login(page)` logs in through the extension's video list. It is a different helper from the web app `login`.
- `openPanelWithTracks(context, youtubeId)` opens a watch page with the caption panel showing the ko and en tracks, and returns the page and the panel's shadow host. `openYouTubeTab(context, youtubeId)` opens the watch page alone, for tests that start with the panel closed.
- `createBookmarkAt(host, { index, start, end })` selects part of a caption inside the panel's shadow root and bookmarks it.

The tests never load the real youtube.com. The `context` fixture serves `https://www.youtube.com/**` from a route handler in `e2e/ext/youtube-mock.ts`. Chrome injects content scripts by URL, so the mocked watch page still gets them. The page has only what the content script reads, and the player API and caption tracks come from the fixtures in `scripts/youtube-json/<id>/`, so `youtubeId` must be one of those. Every other youtube.com request is aborted. `pnpm test-youtube` covers changes to the real page and API.

The study page's YouTube player runs in the server's player page, which the study page frames. `mockYouTubePlayer(page, { frameSelector: "iframe[src$='/player/']" })` replaces YouTube's script in that frame with the mock player that the web app's tests use. `pnpm test-youtube` builds the extension and serves the web app the same way as `pnpm test-e2e`, and plays a real embed through the player page.

A push or pull test needs only the video list. To give push a session, create a bookmark in the content script panel rather than writing to IndexedDB, so the video reaches the video list through the same path as in real use. `seedVideoIndex(page, entries)` writes index entries alone, for tests about the list and its sync badges.

When a test opens a YouTube tab after the default `page`, call `page.bringToFront()` before using the video list, because clicks in a background tab can stall.

## Iterate on Failures

- Run `pnpm test-e2e -x` to stop at the first failure instead of waiting for the full suite.
- Read `test-results/report.json` to measure how a change affects test timing.

## Record Traces

Local runs record traces in `test-results/trace-pack.html` by default. Use `E2E_TRACE=0` to disable tracing or `pnpm test-e2e-trace` to explicitly enable it. CI runs with tracing off by default. Extension tests record traces too. The YouTube tests do not, because they use their own config.

## Record Traces on GitHub Actions

A same-repository PR that changes e2e specs traces those specs on each push. Find the trace link in the PR description. Changed specs under `e2e/youtube` are skipped.

To trace existing specs that the PR does not change, or test a branch manually:

```sh
gh workflow run e2e-trace.yml --ref main \
  -f ref=my-branch \
  -f tests='e2e/sync.spec.ts e2e/ext/video-list.spec.ts'
```

Separate test file filters with spaces. A filter can match specs in both the web app and extension projects. Add `-f grep='push'` to filter by test title. You can also run **E2E trace** from the repository's Actions tab.
