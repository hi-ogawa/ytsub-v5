import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { decks } from "../db/schema.ts";

/** Get a deck that belongs to the user */
export async function getOwnedDeck({
  deckId,
  userId,
}: {
  deckId: string;
  userId: number;
}) {
  const deck = await db
    .select()
    .from(decks)
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)))
    .get();
  if (!deck) {
    throw new ORPCError("NOT_FOUND", { message: `Deck ${deckId} not found` });
  }
  return deck;
}
