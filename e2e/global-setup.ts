import { execAsync, setupDb } from "./helper";

/** Tests isolate their data by user, so the database is cleared once per run rather than per spec */
export default async function globalSetup() {
  await execAsync("pnpm db:migrate --persist-to .cloudflare/state/e2e");
  await setupDb();
}
