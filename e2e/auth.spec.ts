import { expect } from "@playwright/test";
import { rpcTest as test, createRpcClient, uid } from "./helper.ts";

test.describe("auth endpoints", () => {
  test("unauthenticated API calls return 401", async ({ rpc }) => {
    await expect(rpc.videos.listVideos({})).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  test("register creates user and sets session cookie", async ({ request }) => {
    const username = `user-${uid()}`;
    const response = await request.post("/api/auth/register", {
      data: { json: { username, password: "testpassword" } },
    });
    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.json.ok).toBe(true);
    const setCookie = response.headers()["set-cookie"];
    expect(setCookie).toContain("session=");
    expect(setCookie).toContain("HttpOnly");
  });

  test("register duplicate username returns conflict", async ({ rpc }) => {
    const username = `user-${uid()}`;
    // Register first
    await rpc.auth.register({
      username,
      password: "testpassword",
    });
    // Try again
    await expect(
      rpc.auth.register({
        username,
        password: "testpassword",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("login with wrong password returns 401", async ({ rpc }) => {
    const username = `user-${uid()}`;
    // Register first
    await rpc.auth.register({
      username,
      password: "testpassword",
    });
    await expect(
      rpc.auth.login({
        username,
        password: "badpassword",
      }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  test("login with correct password sets session cookie", async ({
    rpc,
    request,
  }) => {
    const username = `user-${uid()}`;
    // Register first
    await rpc.auth.register({
      username,
      password: "testpassword",
    });
    const response = await request.post("/api/auth/login", {
      data: { json: { username, password: "testpassword" } },
    });
    expect(response.ok()).toBe(true);
    const setCookie = response.headers()["set-cookie"];
    expect(setCookie).toContain("session=");
    expect(setCookie).toContain("HttpOnly");
  });

  test("authenticated API calls succeed with cookie", async ({ rpc }) => {
    const username = `user-${uid()}`;
    await rpc.auth.register({
      username,
      password: "testpassword",
    });

    // Now API calls should work (Playwright request context keeps cookies)
    await rpc.videos.listVideos({});
  });

  test("auth check returns status", async ({ rpc }) => {
    const username = `user-${uid()}`;
    // Before login
    const before = await rpc.auth.check();
    expect(before.authenticated).toBe(false);

    // Register
    await rpc.auth.register({
      username,
      password: "testpassword",
    });

    // After register
    const after = await rpc.auth.check();
    expect(after.authenticated).toBe(true);
  });

  test("login returns token in body", async ({ rpc }) => {
    const username = `user-${uid()}`;
    await rpc.auth.register({
      username,
      password: "testpassword",
    });
    // Logout to clear cookie
    await rpc.auth.logout();

    const body = await rpc.auth.login({
      username,
      password: "testpassword",
    });
    expect(body.token).toBeTruthy();
    expect(typeof body.token).toBe("string");
  });

  test("bearer token auth works for API calls", async ({ rpc, request }) => {
    const username = `user-${uid()}`;
    await rpc.auth.register({
      username,
      password: "testpassword",
    });
    const { token } = await rpc.auth.login({
      username,
      password: "testpassword",
    });

    // Logout to clear cookie — force bearer-only path
    await rpc.auth.logout();

    // Use bearer token directly
    await createRpcClient(request, { token }).videos.listVideos({});
  });

  test("bearer token auth check works", async ({ rpc, request }) => {
    const username = `user-${uid()}`;
    await rpc.auth.register({
      username,
      password: "testpassword",
    });
    const { token } = await rpc.auth.login({
      username,
      password: "testpassword",
    });
    await rpc.auth.logout();

    const body = await createRpcClient(request, { token }).auth.check({});
    expect(body.authenticated).toBe(true);
  });

  test("logout clears session", async ({ rpc, request }) => {
    const username = `user-${uid()}`;
    await rpc.auth.register({
      username,
      password: "testpassword",
    });

    const logoutResponse = await request.post("/api/auth/logout", {
      data: { json: {} },
    });
    expect(logoutResponse.ok()).toBe(true);
    const setCookie = logoutResponse.headers()["set-cookie"];
    expect(setCookie).toContain("Max-Age=0");
  });
});
