import { expect, test } from "@playwright/test";

test("the reference renders each procedure's input and description without sign-in", async ({
  request,
}) => {
  const response = await request.get("/api/_reference");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe(
    "text/markdown; charset=utf-8",
  );
  const reference = await response.text();
  expect(reference).toContain(
    [
      "```ts",
      "cards/listCards {",
      "  deckId: string;",
      "  cursor?: { createdAt: string; rowid: number };",
      "  limit?: number = 100;",
      "}",
      "```",
      "",
      "Returns `{ items, nextCursor? }` with the deck's cards, oldest first, with their scheduling state and the `bookmarkId`, `videoId`, and `youtubeId` they point at. Cards whose bookmark is gone, such as after a push that dropped it, aren't listed. `limit` is at most 1000.",
    ].join("\n"),
  );
  expect(reference).toContain(
    [
      "```ts",
      "decks/listVideos { deckId: string; includeArchived?: boolean = false }",
      "```",
      "",
      "Returns `{ items }` with every video that has at least one bookmark, all at once and most recently edited first. Each has its `videoId`, `youtubeId`, `title`, `bookmarkCount`, and `cardCount`, the number of its bookmarks that have a card in the deck. Archived videos are left out unless `includeArchived` is true.",
    ].join("\n"),
  );
});
