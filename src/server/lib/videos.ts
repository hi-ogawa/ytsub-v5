import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { DATETIME_NOW, ISO_NOW, videos } from "../db/schema.ts";

/** Mark the video as edited on the server, so the app offers a pull */
export async function touchVideo(videoId: number) {
  await db
    .update(videos)
    .set({ updatedAt: DATETIME_NOW, editedAt: ISO_NOW })
    .where(eq(videos.id, videoId));
}
