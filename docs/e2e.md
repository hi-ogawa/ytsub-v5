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

A test that needs server data creates it through the API under its own user, instead of relying on shared seed data. Generated values read as arbitrary rather than as real words, so an assertion shows where its value came from and a text match finds only what it means.

The extension tests' mocked YouTube serves a generated video for any id, so only the tests in `e2e/youtube/` depend on real videos.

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
