import { expect, test } from "@playwright/test";

test("the reference is served without sign-in", async ({ request }) => {
  const response = await request.get("/api/_reference");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe(
    "text/markdown; charset=utf-8",
  );
  expect(await response.text()).toContain(
    "auth/login { username: string; password: string }",
  );
});
