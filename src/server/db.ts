import { env } from "cloudflare:workers";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema.ts";

export const db = drizzle(env.DB, { schema });

/** Same as `new Date().toISOString()`, to the millisecond */
export const ISO_NOW = sql`strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

/** Mark the video as edited on the server, so the app offers a pull */
export async function touchVideo(videoId: number) {
  await db
    .update(schema.videos)
    .set({ updatedAt: sql`datetime('now')`, editedAt: ISO_NOW })
    .where(eq(schema.videos.id, videoId));
}

// D1 has a 100 SQL variable limit per query.
// Use sql.raw() for number literals to reduce bind param count.
/** 2 bind params per row (text1, text2) */
export const CAPTION_BATCH_SIZE = 10;
/** 6 bind params per row (id, text, translation, context, etymology, notes) */
export const BOOKMARK_BATCH_SIZE = 10;
/**
 * Up to 12 bind params per row (id, deck_id, bookmark_id, due, last_review,
 * and the seven scheduler fields, which Drizzle sends as params from their
 * defaults)
 */
export const CARD_BATCH_SIZE = 8;
/** 16 bind params per row, one per column */
export const REVIEW_LOG_BATCH_SIZE = 6;
/** Ids per `IN (...)` list, leaving room for the query's other params */
export const ID_BATCH_SIZE = 90;
