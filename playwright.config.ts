import net from "node:net";
import { defineConfig, devices } from "@playwright/test";

const server = process.env.E2E_SERVER ?? "build";
if (server !== "build" && server !== "dev" && server !== "none") {
  throw new Error(
    `Invalid E2E_SERVER: ${server}. Expected build, dev, or none.`,
  );
}

// Resolve the port once and share it with Playwright workers. The server binds
// it only after the build, and Playwright accepts any server that answers on it
// by then, so concurrent runs from other worktrees must not share a preferred port.
const port =
  server === "none"
    ? undefined
    : process.env.E2E_PORT
      ? Number(process.env.E2E_PORT)
      : await getFreePort();
if (port !== undefined) {
  process.env.E2E_PORT = String(port);
}

const traceEnabled = process.env.E2E_TRACE === "1";

export default defineConfig({
  // The CI runner has 4 vCPUs, and each worker runs a Chromium, so more workers
  // only slow each test down there. Locally, Playwright uses half the cores.
  workers: process.env.CI ? 3 : undefined,
  // The youtube project runs against real YouTube pages, so `E2E_SERVER=none`
  // skips the app server and its database setup.
  ...(port !== undefined && {
    globalSetup: "./e2e/global-setup.ts",
    webServer: {
      command:
        server === "dev"
          ? `pnpm dev --port ${port} --strictPort`
          : `pnpm build && pnpm preview --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      reuseExistingServer: false,
      env: {
        APP_PERSIST_TO: ".wrangler/state/e2e",
      },
    },
  }),
  expect: {
    timeout: 2000,
  },
  use: {
    baseURL: port !== undefined ? `http://localhost:${port}` : undefined,
    actionTimeout: 2000,
    trace: traceEnabled ? { mode: "on", screenshots: false } : "off",
    ...devices["Desktop Chrome"],
    channel: "chromium",
  },
  forbidOnly: !!process.env.CI,
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/report.json" }],
    ["@hiogawa/playwright-trace-pack/reporter"],
    ...(process.env.CI ? [["github"] as const] : []),
  ],
  projects: [
    {
      name: "app",
      testDir: "./e2e",
      testIgnore: ["e2e/ext/**", "e2e/youtube/**"],
    },
    {
      name: "ext",
      testDir: "./e2e/ext",
    },
    {
      name: "youtube",
      testDir: "./e2e/youtube",
      expect: {
        timeout: 10_000,
      },
      use: {
        actionTimeout: 10_000,
        navigationTimeout: 30_000,
      },
    },
  ],
});

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, () => {
      const port = (server.address() as net.AddressInfo).port;
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve(port);
        }
      });
    });
  });
}
