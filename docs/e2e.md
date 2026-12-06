# E2E Tests

The web app and extension e2e tests are two Playwright projects, `app` and `ext`, in `playwright.config.ts`. The subtitle extraction tests run against real YouTube pages with their own config, `playwright.youtube.config.ts`.

```sh
pnpm test-e2e                          # web app and extension
pnpm test-e2e e2e/sync.spec.ts         # one file
pnpm test-e2e --project=app            # one project
pnpm test-e2e -x                       # stop at the first failure
E2E_SERVER=dev pnpm test-e2e           # against the dev server
pnpm test-youtube                      # real YouTube pages
```

`pnpm test-e2e` builds the extension, then Playwright builds the web app and serves it with `vite preview`, so the tests run the worker that ships. `E2E_SERVER=dev` serves the web app with `pnpm dev` instead and skips that build. Running `pnpm exec playwright test` directly skips the extension build. The tests share one local database, separate from the dev database, so they run one at a time.

## Choose Between the Extension and the Web App

[Architecture overview](architecture.md#share-one-ui-across-the-extension-and-the-web-app) lists what each surface can do, which decides where a test can run.

| Test in        | What                                                                     | Setup                                                                                                         |
| -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `e2e/ext/`     | The caption panel, the bookmarks page, and push and pull from either one | Fixtures in `e2e/ext/helper.ts`. No login or server state unless the test syncs                               |
| `e2e/` (`app`) | Login, the server APIs, and the viewer for pulled videos                 | `test` from `e2e/helper.ts`, `setupDb({ seed: true })`, `login(page)`, and a pull before opening a video page |

No test loads the real youtube.com. The extension tests get a mocked watch page with only what the content script reads, and its caption tracks come from `scripts/youtube-json/<id>/`, so the video must be one of those. The web app tests get a mock player from the `test` fixture in `e2e/helper.ts`. `pnpm test-youtube` covers the real page and API.

The seed videos are the `import.json` files in `scripts/db-seed-json/<id>/`. To add one, build its `payload.json` as the Zamak skill's [Create a video](../skills/zamak/references/tasks/create-video.md) describes, save it there as `import.json`, and run `pnpm db:seed-gen`.

## Write Tests

- Keep the structure flat. Don't nest `test.describe`, and call `setupDb()` and `login()` inline in each test.
- Prefer one rich flow test over several thin tests with one assertion each, because each test pays for its own navigation.
- Wrap a helper that performs page actions or calls the server in `test.step(name, fn, { box: true })`, so traces show it as one named step and a failure points at the spec line that called it.
- Scope selectors to a `data-testid` or a panel container, because text can repeat across the page. Prefer `getByTestId`, then `getByRole` scoped to a container, then page-wide `getByText`.
- Assert UI state through ARIA or `data-*` attributes, not styling classes, so a restyle doesn't break a test. When a component lacks the attribute, add it to the component.
- Create a bookmark in the caption panel rather than writing to IndexedDB, so the video reaches the bookmarks page the same way it does in real use.

## Record Traces

Local runs record traces in `test-results/trace-pack.html`, and CI runs without them. `E2E_TRACE=0` turns tracing off, and `pnpm test-e2e-trace` turns it on. The YouTube tests don't record traces.

To check a UI change while working on it, run one spec on the surface that shows it and open its trace:

```sh
pnpm test-e2e e2e/ext/caption-panel.spec.ts -g "<pattern>"
```

On GitHub Actions, a same-repository PR traces the specs it changes on each push, except those under `e2e/youtube`, and links the trace in the PR description. To trace other specs or another branch, run **E2E trace** from the Actions tab or:

```sh
gh workflow run e2e-trace.yml --ref main \
  -f ref=my-branch \
  -f tests='e2e/sync.spec.ts e2e/ext/bookmarks-page.spec.ts'
```

Separate file filters with spaces, and add `-f grep='push'` to filter by test title.
