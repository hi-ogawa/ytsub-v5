import { expect, test } from "@playwright/test";
import { callApi, setupDb } from "./helper.ts";

test.beforeAll(async () => {
  await setupDb();
});

test.describe("auth endpoints", () => {
  test("unauthenticated API calls return 401", async ({ request }) => {
    await expect(callApi(request, "videos/listVideos", {})).rejects.toThrow(
      "401",
    );
  });

  test("register creates user and sets session cookie", async ({ request }) => {
    const response = await request.post("/api/auth/register", {
      data: { json: { username: "newuser", password: "testpassword" } },
    });
    expect(response.ok()).toBe(true);
    const body = await response.json();
    expect(body.json.ok).toBe(true);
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
    await expect(
      callApi(request, "auth/register", {
        username: "dupuser",
        password: "testpassword",
      }),
    ).rejects.toThrow("409");
  });

  test("login with wrong password returns 401", async ({ request }) => {
    // Register first
    await callApi(request, "auth/register", {
      username: "wrongpw",
      password: "testpassword",
    });
    await expect(
      callApi(request, "auth/login", {
        username: "wrongpw",
        password: "badpassword",
      }),
    ).rejects.toThrow("401");
  });

  test("login with correct password sets session cookie", async ({
    request,
  }) => {
    // Register first
    await callApi(request, "auth/register", {
      username: "loginuser",
      password: "testpassword",
    });
    const response = await request.post("/api/auth/login", {
      data: { json: { username: "loginuser", password: "testpassword" } },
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
    await callApi(request, "videos/listVideos", {});
  });

  test("auth check returns status", async ({ request }) => {
    // Before login
    const before = await callApi(request, "auth/check");
    expect(before.authenticated).toBe(false);

    // Register
    await callApi(request, "auth/register", {
      username: "checkuser",
      password: "testpassword",
    });

    // After register
    const after = await callApi(request, "auth/check");
    expect(after.authenticated).toBe(true);
  });

  test("login returns token in body", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "tokenuser",
      password: "testpassword",
    });
    // Logout to clear cookie
    await callApi(request, "auth/logout");

    const body = await callApi(request, "auth/login", {
      username: "tokenuser",
      password: "testpassword",
    });
    expect(body.token).toBeTruthy();
    expect(typeof body.token).toBe("string");
  });

  test("bearer token auth works for API calls", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "beareruser",
      password: "testpassword",
    });
    const { token } = await callApi(request, "auth/login", {
      username: "beareruser",
      password: "testpassword",
    });

    // Logout to clear cookie — force bearer-only path
    await callApi(request, "auth/logout");

    // Use bearer token directly
    await callApi(request, "videos/listVideos", {}, { token });
  });

  test("bearer token auth check works", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "bearercheck",
      password: "testpassword",
    });
    const { token } = await callApi(request, "auth/login", {
      username: "bearercheck",
      password: "testpassword",
    });
    await callApi(request, "auth/logout");

    const body = await callApi(request, "auth/check", {}, { token });
    expect(body.authenticated).toBe(true);
  });

  test("logout clears session", async ({ request }) => {
    await callApi(request, "auth/register", {
      username: "logoutuser",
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
