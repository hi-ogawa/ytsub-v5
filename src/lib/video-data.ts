import z from "zod";

/** The input of `videos/importVideo`, a whole video as a push or an agent sends it */
export const IMPORT_VIDEO_INPUT_SCHEMA = z.object({
  video: z.object({
    youtubeId: z.string(),
    title: z.string(),
    channelName: z.string().optional().default(""),
    channelId: z.string().optional().default(""),
    duration: z.number().int().optional().default(0),
    vssId1: z.string(),
    vssId2: z.string(),
    // The pushing client's edit time. An import without one counts as
    // an edit made now.
    editedAt: z.string().optional(),
    // The edit time of the pushing client's last sync. With one, the push
    // fails when the stored video has a different edit time, which means
    // another device pushed since.
    syncedEditedAt: z.string().optional(),
  }),
  captions: z.array(
    z.object({
      idx: z.number().int(),
      begin: z.number(),
      end: z.number(),
      text1: z.string().optional().default(""),
      text2: z.string().optional().default(""),
    }),
  ),
  bookmarks: z
    .array(
      z.object({
        // No default, unlike createBookmarks: a push replaces the
        // video's bookmarks, so a bookmark sent without its id would
        // get a new one on every push.
        id: z.string(),
        text: z.string(),
        translation: z.string().optional().default(""),
        captionIdx: z.number().int(),
        side: z.number().int().optional().default(0),
        offset: z.number().int().optional().default(0),
        context: z.string().optional().default(""),
        etymology: z.string().optional().default(""),
        notes: z.string().optional().default(""),
      }),
    )
    .optional()
    .default([]),
});

export type ImportVideoInput = z.input<typeof IMPORT_VIDEO_INPUT_SCHEMA>;

/** A video as the server stores it, which pull and the video list return */
export interface ServerVideo {
  id: number;
  youtubeId: string;
  title: string;
  channelName: string;
  channelId: string;
  duration: number;
  vssId1: string;
  vssId2: string;
  editedAt: string;
  archivedAt: string | null;
}

/** A whole video as the server returns it for a pull */
export interface ServerSession {
  video: ServerVideo;
  captions: {
    id: number;
    idx: number;
    begin: number;
    end: number;
    text1: string;
    text2: string;
  }[];
  bookmarks: {
    id: string;
    captionId: number | null;
    text: string;
    side: number;
    offset: number;
    translation: string;
    context: string;
    timestamp: number;
    etymology: string;
    notes: string;
    createdAt: string;
  }[];
}
