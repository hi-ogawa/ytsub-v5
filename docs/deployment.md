# Deployment & Infrastructure

## Stack

- **Runtime**: Cloudflare Workers (entry: `src/server/index.ts`)
- **Database**: Cloudflare D1 (`zamak` for production, `zamak-staging` for Previews)
- **Assets**: SPA mode, worker-first for `/api/*`
- **Auth**: secrets as Cloudflare secrets (not in `cloudflare.config.ts`)
- **CLI**: [`cf`](https://developers.cloudflare.com/cf/), with the Worker configured in `cloudflare.config.ts`
- **CI/CD**: [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), connected to this repo

## Deploys and Previews

Workers Builds builds every push with `pnpm build`, then runs one of two commands:

| Branch         | Command                | What it does                                                                                                                                       |
| -------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`         | `pnpm release`         | Applies pending migrations to `zamak`, then deploys to production, skipping both when a newer commit is already on `main`                          |
| Other branches | `pnpm release-preview` | Applies pending migrations to `zamak-staging`, then creates or updates the branch's [Preview](https://developers.cloudflare.com/workers/previews/) |

Workers Builds doesn't keep `main` builds in commit order, so an older commit's build can deploy after a newer one's. To prevent that, `pnpm release` in Workers Builds first checks that the build's commit is still the tip of `main`, and fails the build before migrating otherwise. A PR gets a comment with its Preview URL. Check the build log in the Cloudflare dashboard when a deploy or Preview fails.

Migrations run before the new code goes live, so code can rely on the schema of its own commit. If the deploy step fails after migrating, production runs the old code on the new schema until the next deploy.

`cf deploy` and `cf previews deploy` run with `--prebuilt`, so they deploy what `pnpm build` wrote to `.cloudflare/output` instead of building again. Without it, `cf` would build with its own detected command, `vp build`, which doesn't read `vite.web.config.ts`. A Preview needs a build made for Previews, so `pnpm release-preview` builds again with `CLOUDFLARE_PREVIEW_BUILD=true`, which is how `cf previews deploy` marks its own builds.

Previews don't inherit production bindings or secrets. `cloudflare.config.ts` binds `DB` to `zamak-staging` when it builds a Preview. `cf d1` commands take a database ID rather than a binding, so the release scripts name each database by its ID. All Previews share it, so two open PRs with different new migrations conflict, and a closed PR can leave a migration behind. Its data is disposable, so fix such a conflict in place, for example by dropping its tables, including `d1_migrations`, and applying the migrations again.

To try the extension against a Preview, set its server URL in the Advanced dialog to the Preview URL. Previews use the staging database, so register a separate account there.

## Deploying Manually

Run the same command from a machine logged in with `pnpm cf auth login`:

```sh
pnpm build
pnpm release
```

## Extension Compatibility

The extension on the Chrome Web Store is version 0.2.0. It predates server sync and makes no server calls, so a deploy only needs to work with extension builds made from the repo.

This changes once a version with sign-in is published. From then on, every deploy must keep the API compatible with the published extension, because users get extension updates only after store review, while the server changes on every deploy.

## Adding a New Migration

1. Create `src/server/migrations/NNNN_description.sql` (next sequential number)
2. Update `src/server/lib/schema.ts` to match the new schema
3. Test locally — `pnpm db:migrate` runs automatically during `pnpm dev`
4. Commit the migration + schema changes. The PR's Preview applies it to `zamak-staging`, and the merge applies it to `zamak`

To see what is pending on production:

```sh
pnpm cf d1 migrations list 2ba37284-043a-405b-ad1d-b045f96387b1 --dir src/server/migrations
```

## Secrets Management

Production secrets are set with `cf workers secrets update`, which creates a new Worker version with the secret:

```sh
echo "value" | pnpm cf workers secrets update SECRET_NAME --worker zamak --type secret_text
```

Previews read secrets from the Previews Base configuration instead. `cf` has no command for it, so set them in the Cloudflare dashboard: open the `zamak` Worker, go to Settings, and select **Previews Base** under Variables and secrets. New Previews get those secrets when they are created.

Current secrets, needed in both places:

- `AUTH_SECRET` — session signing key. Use a different value for Previews

The values in `.dev.vars` are dev-only defaults. Secrets override them in production.

## Initial Setup

These steps are one-time. Create the D1 databases and put each returned ID in `cloudflare.config.ts` and in the `release` and `release-preview` scripts:

```sh
pnpm cf d1 create --name zamak
pnpm cf d1 create --name zamak-staging
```

Set the secrets for production and Previews as above.

In the Cloudflare dashboard, open the `zamak` Worker, then go to Settings > Builds:

1. Connect the `hi-ogawa/ytsub-v5` repository, with `main` as the production branch
2. Set the build command to `pnpm build`
3. Set the deploy command to `pnpm release`
4. Enable Previews, and set the preview command to `pnpm release-preview`

If the dashboard sets up non-production branch builds instead, Previews still get created, but the PR comment has no Preview URL. Switch the Worker to Previews with the [`cf` CLI](https://developers.cloudflare.com/cf/get-started/), taking the Worker's ID from `cf workers scripts search --name zamak`:

```sh
cf builds workers migrate-to-previews <worker-id> --deploy-command "pnpm release-preview"
```
