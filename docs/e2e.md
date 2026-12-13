# E2E Tests

The web app tests in `e2e/` and the extension tests in `e2e/ext/` run against a local server as the `main` Playwright project. Tests against real YouTube pages sit beside the tests of what they cover, such as subtitle extraction in `e2e/ext/subtitle-extraction.spec.ts`, and carry the `@youtube` tag, which the `youtube` project selects and `main` leaves out. `youtube` runs only when named with `--project=youtube`, as `pnpm test-youtube` does, so `pnpm test-e2e` and CI never depend on YouTube.

```sh
pnpm test-e2e                          # web app and extension against the production build preview server
pnpm test-e2e e2e/sync.spec.ts         # one file
pnpm test-e2e e2e/ext                  # extension tests only
pnpm test-e2e -x                       # stop at the first failure
E2E_SERVER=dev pnpm test-e2e           # against the dev server
E2E_TRACE=1 pnpm test-e2e              # enable trace
pnpm test-youtube                      # real YouTube pages
```

## YouTube Dependency

The extension tests use a mocked YouTube watch page that serves a generated video for any id, and the web app tests get a mock iframe player, so only the tests tagged `@youtube` depend on real YouTube.

## Database

The tests share one local database, separate from the dev database. Each test keeps to its own user, so spec files run in parallel, and the global setup clears the database once per run.

## Test Data

A test that needs server data creates it through the API under its own user, instead of relying on shared seed data.

## Write Tests

- Prefer one rich flow test over several thin tests with one assertion each, because each test pays for its own navigation.
- Add short narrative comments before each logical phase of an E2E test, describing the user action and expected behavior so the comments alone convey the scenario. Use direct, verb-led wording for actions, such as "Pull a video and open it in the viewer."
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
