// Migrate and deploy production, unless a newer commit is already on main.
// Workers Builds can finish an older main build after a newer one, which would
// put the older code back over the newer deploy.
// Usage: node scripts/release.ts

import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// The repo is public, so reading main's tip needs no credentials in CI
const REPO_URL = "https://github.com/hi-ogawa/ytsub-v5.git";

async function main() {
  const commit = await getBuildCommit();
  if (!(await checkTipOfMain(commit))) {
    return;
  }
  await run("wrangler", ["d1", "migrations", "apply", "DB", "--remote"]);
  // A newer commit can land on main while the migrations run
  if (!(await checkTipOfMain(commit))) {
    return;
  }
  await run("wrangler", ["deploy"]);
}

async function getBuildCommit(): Promise<string> {
  if (process.env.WORKERS_CI_COMMIT_SHA) {
    return process.env.WORKERS_CI_COMMIT_SHA;
  }
  const { stdout } = await execFileAsync("git", ["rev-parse", "HEAD"]);
  return stdout.trim();
}

async function checkTipOfMain(commit: string): Promise<boolean> {
  const { stdout } = await execFileAsync("git", [
    "ls-remote",
    REPO_URL,
    "refs/heads/main",
  ]);
  const tip = stdout.split(/\s/)[0];
  if (tip === commit) {
    return true;
  }
  console.log(
    `Skipping the release: ${commit} is no longer the tip of main (${tip}), and the newer commit's build releases instead.`,
  );
  return false;
}

// Streams the command's output into the build log
function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(" ")} exited with ${code}`));
      }
    });
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
