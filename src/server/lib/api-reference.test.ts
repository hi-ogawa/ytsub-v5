import { expect, test, vi } from "vitest";
import { router } from "../rpc.ts";
import { formatApiReference } from "./api-reference.ts";

// The router's modules read bindings from it at import time
vi.mock("cloudflare:workers", () => ({ env: {} }));

test("formatApiReference", () => {
  const reference = formatApiReference(router);
  expect(getEntry({ reference, name: "cards/listCards" }))
    .toMatchInlineSnapshot(`
    "\`\`\`ts
    cards/listCards {
      deckId: string;
      cursor?: { createdAt: string; rowid: number };
      limit?: number = 100;
    }
    \`\`\`
    Returns \`{ items, nextCursor? }\` with the deck's cards, oldest first, with their scheduling state and the \`bookmarkId\`, \`videoId\`, and \`youtubeId\` they point at. Cards whose bookmark is gone aren't listed. \`limit\` is at most 1000."
  `);
  expect(getEntry({ reference, name: "decks/listVideos" }))
    .toMatchInlineSnapshot(`
    "\`\`\`ts
    decks/listVideos { deckId: string; includeArchived?: boolean = false }
    \`\`\`
    Returns \`{ items }\` with every video that has at least one bookmark, all at once and most recently edited first. Each has its \`videoId\`, \`youtubeId\`, \`title\`, \`bookmarkCount\`, and \`cardCount\`, the number of its bookmarks that have a card in the deck. Archived videos are left out unless \`includeArchived\` is true."
  `);
});

function getEntry({ reference, name }: { reference: string; name: string }) {
  return reference
    .split("\n\n")
    .find((section) => section.startsWith(`\`\`\`ts\n${name} `));
}
