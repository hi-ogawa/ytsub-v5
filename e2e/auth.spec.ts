import { expect, test } from "@playwright/test";
import { callApi, readResult, setupDb } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.describe("auth endpoints", () => {
  test("unauthenticated API calls return 401", async ({ request }) => {
    const response = await callApi(request, "videos/listVideos", {});
    expect(response.status()).toBe(401);
  });

  test("register creates user and sets session cookie", async ({ request }) => {
    const response = await callApi(request, "auth/register", {
      username: "newuser",
      password: "testpassword",
    });
    expect(response.ok()).toBe(true);
    const body = await readResult(response);
    expect(body.ok).toBe(true);
    const setCookie = response.headers()["set-cookie"];
    expect(setCookie).toContain("session=");
    expect(setCookie).toContain("HttpOnly");
  });

  test("register duplicate username returns conflict", async ({ request }) => {
    // Register first
    await callApi(request, "auth/register", {
      username: "dupuser",
      password: "testpassword",
    });
    // Try again
    const response = await callApi(request, "auth/register", {
      username: "dupuser",
      password: "testpassword",
    });
    expect(response.status()).toBe(409);
  });

  test("login with wrong password returns 401", async ({ request }) => {
    // Register first
    await callApi(request, "auth/register", {
      username: "wrongpw",
      password: "testpassword",
    });
    const response = await callApi(request, "auth/login", {
      username: "wrongpw",
      password: "badpassword",
    });
    expect(response.status()).toBe(401);
  });

  test("login with correct password sets session cookie", async ({
    request,
  }) => {
    // Register first
    await callApi(request, "auth/register", {
      username: "loginuser",
      password: "testpassword",
    });
    const response = await callApi(request, "auth/login", {
      username: "loginuser",
      password: "testpassword",
    });
    expect(response.ok()).toBe(true);
    const setCookie = response.headers()["set-cookie"];
    expect(setCookie).toContain("session=");
    expect(setCookie).toContain("HttpOnly");
  });

  test("authenticated API calls succeed with cookie", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "autheduser",
      password: "testpassword",
    });

    // Now API calls should work (Playwright request context keeps cookies)
    const response = await callApi(request, "videos/listVideos", {});
    expect(response.ok()).toBe(true);
  });

  test("auth check returns status", async ({ request }) => {
    // Before login
    const before = await callApi(request, "auth/check");
    expect((await readResult(before)).authenticated).toBe(false);

    // Register
    await callApi(request, "auth/register", {
      username: "checkuser",
      password: "testpassword",
    });

    // After register
    const after = await callApi(request, "auth/check");
    expect((await readResult(after)).authenticated).toBe(true);
  });

  test("login returns token in body", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "tokenuser",
      password: "testpassword",
    });
    // Logout to clear cookie
    await callApi(request, "auth/logout");

    const response = await callApi(request, "auth/login", {
      username: "tokenuser",
      password: "testpassword",
    });
    const body = await readResult(response);
    expect(body.token).toBeTruthy();
    expect(typeof body.token).toBe("string");
  });

  test("bearer token auth works for API calls", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "beareruser",
      password: "testpassword",
    });
    const loginResponse = await callApi(request, "auth/login", {
      username: "beareruser",
      password: "testpassword",
    });
    const { token } = await readResult(loginResponse);

    // Logout to clear cookie — force bearer-only path
    await callApi(request, "auth/logout");

    // Use bearer token directly
    const response = await callApi(request, "videos/listVideos", {}, { token });
    expect(response.ok()).toBe(true);
  });

  test("bearer token auth check works", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "bearercheck",
      password: "testpassword",
    });
    const loginResponse = await callApi(request, "auth/login", {
      username: "bearercheck",
      password: "testpassword",
    });
    const { token } = await readResult(loginResponse);
    await callApi(request, "auth/logout");

    const response = await callApi(request, "auth/check", {}, { token });
    expect(response.ok()).toBe(true);
    const body = await readResult(response);
    expect(body.authenticated).toBe(true);
  });

  test("logout clears session", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "logoutuser",
      password: "testpassword",
    });

    const logoutResponse = await callApi(request, "auth/logout");
    expect(logoutResponse.ok()).toBe(true);
    const setCookie = logoutResponse.headers()["set-cookie"];
    expect(setCookie).toContain("Max-Age=0");
  });
});
