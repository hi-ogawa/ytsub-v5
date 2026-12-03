// Migrate and deploy production, unless a newer commit is already on main.
// Workers Builds can finish an older main build after a newer one, which would
// put the older code back over the newer deploy.
// Usage: node scripts/release.ts

import { execFileSync } from "node:child_process";

// The repo is public, so reading main's tip needs no credentials in CI
const REPO_URL = "https://github.com/hi-ogawa/ytsub-v5.git";

function main() {
  const commit = getBuildCommit();
  if (!checkTipOfMain(commit)) {
    return;
  }
  run("wrangler", ["d1", "migrations", "apply", "DB", "--remote"]);
  // A newer commit can land on main while the migrations run
  if (!checkTipOfMain(commit)) {
    return;
  }
  run("wrangler", ["deploy"]);
}

function getBuildCommit(): string {
  return (
    process.env.WORKERS_CI_COMMIT_SHA ??
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
  );
}

function checkTipOfMain(commit: string): boolean {
  const output = execFileSync(
    "git",
    ["ls-remote", REPO_URL, "refs/heads/main"],
    { encoding: "utf8" },
  );
  const tip = output.split(/\s/)[0];
  if (tip === commit) {
    return true;
  }
  console.log(
    `Skipping the release: ${commit} is no longer the tip of main (${tip}), and the newer commit's build releases instead.`,
  );
  return false;
}

function run(command: string, args: string[]) {
  execFileSync(command, args, { stdio: "inherit" });
}

main();
