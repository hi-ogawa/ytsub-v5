# E2E Tests

The web app and extension e2e tests are two Playwright projects, `app` and `ext`, in `playwright.config.ts`. The subtitle extraction tests run against real YouTube pages with their own config, `playwright.youtube.config.ts`.

```sh
pnpm test-e2e                          # web app and extension against the production build preview server
pnpm test-e2e e2e/sync.spec.ts         # one file
pnpm test-e2e --project=app            # one project
pnpm test-e2e -x                       # stop at the first failure
E2E_SERVER=dev pnpm test-e2e           # against the dev server
E2E_TRACE=1 pnpm test-e2e              # enable trace
pnpm test-youtube                      # real YouTube pages
```

## YouTube Dependency

The extension tests use a mocked YouTube watch page and the web app tests get a mock iframe player to avoid a dependency on the real YouTube player.

## Database

The tests share one local database, separate from the dev database, so they run one at a time.

## Test Data

A test registers its own user, so it sees only the data it creates. It creates the videos, bookmarks, and decks it needs through the API, as `addBookmarks` and `addCards` in `e2e/helper.ts` do, and asserts on the values those helpers return. A generated value names its field and the video it belongs to, such as `text-<key>-0`, rather than being a real word, so a reader can tell it is arbitrary and a text match finds only the element it means. Tests don't use the server seed in `scripts/db-seed-json/`, which is for local development and the `/_preview` data.

The extension tests open YouTube watch pages from `e2e/ext/youtube-mock.ts`, which serves a generated video for any id, with the same tracks and rows such as `ko-0a ko-0b ko-0c` in each. `openPanelWithTracks` in `e2e/ext/helper.ts` opens a new video unless the test passes the id of one it created on the server. Only `e2e/youtube/` runs against real YouTube pages.

## Write Tests

- Prefer one rich flow test over several thin tests with one assertion each, because each test pays for its own navigation.
- Wrap a helper that performs page actions or calls the server in `test.step(name, fn, { box: true })`, so traces show it as one named step and a failure points at the spec line that called it.
- Scope selectors when similar text repeats across the page. Prefer `getByTestId`, then `getByRole` scoped to a container, then page-wide `getByText`.
- Assert UI state through ARIA or `data-*` attributes, not styling classes, so a restyle doesn't break a test. When a component lacks the attribute, add it to the component.

## Record Traces

Running `E2E_TRACE=1 pnpm test-e2e` generates a trace viewer artifact in `test-results/trace-pack.html`.

On GitHub Actions, a PR runs the specs it changes on each push with tracing enabled, and links the trace artifact in the PR description. To trace other specs or another branch, run **E2E trace** from the Actions tab or:

```sh
gh workflow run e2e-trace.yml --ref main \
  -f ref=my-branch \
  -f tests='e2e/sync.spec.ts e2e/ext/video-list.spec.ts'
```

Separate file filters with spaces, and add `-f grep='push'` to filter by test title.
