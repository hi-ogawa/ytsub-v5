// Workers Builds doesn't keep main builds in commit order, so an older
// commit's build could deploy over a newer one's. Fail such a build, so
// `pnpm release` stops before migrating and deploying.
// Usage: node scripts/check-commit.ts

import { execFileSync } from "node:child_process";

// The repo is public, so reading main's tip needs no credentials in CI
const REPO_URL = "https://github.com/hi-ogawa/ytsub-v5.git";

function main() {
  const commit = process.env.WORKERS_CI_COMMIT_SHA;
  if (!commit) {
    return;
  }
  const output = execFileSync(
    "git",
    ["ls-remote", REPO_URL, "refs/heads/main"],
    { encoding: "utf8" },
  );
  const tip = output.split(/\s/)[0];
  if (tip !== commit) {
    console.error(
      `Superseded: ${commit} is no longer the tip of main (${tip}), so the newer commit's build releases instead.`,
    );
    process.exitCode = 1;
  }
}

main();
