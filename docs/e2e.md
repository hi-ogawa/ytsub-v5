# E2E Tests

`playwright.config.ts` has three Playwright projects. `app` and `ext` are the web app and extension e2e tests, which run against a local server. `youtube` runs the tests tagged `@youtube` against real YouTube pages, which `app` and `ext` leave out. The tag, rather than a folder, selects them, so a test that needs real YouTube sits beside the tests of the code it covers, such as the subtitle extraction tests in `e2e/ext/subtitle-extraction.spec.ts`. `E2E_SERVER=none` skips the server and its database setup, so `pnpm test-youtube` sets it, and `pnpm test-e2e` names the `app` and `ext` projects so CI never reaches real YouTube.

```sh
pnpm test-e2e                            # web app and extension against the production build preview server
pnpm test-e2e e2e/sync.spec.ts           # one file
pnpm exec playwright test --project=app  # one project
pnpm test-e2e -x                         # stop at the first failure
E2E_SERVER=dev pnpm test-e2e             # against the dev server
E2E_TRACE=1 pnpm test-e2e                # enable trace
pnpm test-youtube                        # real YouTube pages
```

## YouTube Dependency

The extension tests use a mocked YouTube watch page and the web app tests get a mock iframe player to avoid a dependency on the real YouTube player. A test that needs real YouTube carries `{ tag: "@youtube" }`, so only `pnpm test-youtube` runs it.

## Database

The tests share one local database, separate from the dev database, so they run one at a time.

The seed videos are the `import.json` files in `scripts/db-seed-json/<id>/`. To add one, build its `payload.json` as the Zamak skill's [Create a video](../skills/zamak/references/tasks/create-video.md) describes, save it there as `import.json`, and run `pnpm db:seed-gen`.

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
