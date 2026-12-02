import { and, eq } from "drizzle-orm";
import z from "zod";
import { authed } from "../auth.ts";
import { db } from "../db.ts";
import { getQueue, selectScheduledDecks } from "../scheduling.ts";
import { decks } from "../schema.ts";

export const decksRouter = authed.router({
  createDeck: authed
    .input(
      z.object({
        id: z
          .string()
          .optional()
          .default(() => crypto.randomUUID()),
        name: z.string().min(1),
      }),
    )
    .handler(async ({ input, context }) => {
      const [row] = await db
        .insert(decks)
        .values({ id: input.id, name: input.name, userId: context.userId })
        .returning({ id: decks.id, name: decks.name });
      return row;
    }),

  listDecks: authed.handler(async ({ context }) => {
    const rows = await selectScheduledDecks()
      .where(eq(decks.userId, context.userId))
      .orderBy(decks.createdAt);
    const now = new Date();
    const items = [];
    for (const row of rows) {
      const { counts } = await getQueue({ ...row, now });
      items.push({ id: row.deck.id, name: row.deck.name, counts });
    }
    return { items };
  }),

  updateDeck: authed
    .input(z.object({ id: z.string(), name: z.string().min(1) }))
    .handler(async ({ input, context }) => {
      const [row] = await db
        .update(decks)
        .set({ name: input.name })
        .where(and(eq(decks.id, input.id), eq(decks.userId, context.userId)))
        .returning({ id: decks.id, name: decks.name });
      if (!row) {
        throw new Error(`Deck ${input.id} not found`);
      }
      return row;
    }),

  deleteDeck: authed
    .input(z.object({ id: z.string() }))
    .handler(async ({ input, context }) => {
      // Cards and their review logs go with the deck through ON DELETE CASCADE
      const [row] = await db
        .delete(decks)
        .where(and(eq(decks.id, input.id), eq(decks.userId, context.userId)))
        .returning({ id: decks.id });
      if (!row) {
        throw new Error(`Deck ${input.id} not found`);
      }
      return row;
    }),
});
