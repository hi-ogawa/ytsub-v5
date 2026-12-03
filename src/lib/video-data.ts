import z from "zod";

/**
 * A whole video as the clients push it and as `import.json` holds it. The
 * server's import takes it as input, so a file that parses here imports there.
 */
export const exportDataSchema = z.object({
  video: z.object({
    youtubeId: z.string(),
    title: z.string(),
    channelName: z.string().optional().default(""),
    channelId: z.string().optional().default(""),
    duration: z.number().int().optional().default(0),
    language1: z.string(),
    language2: z.string(),
    vssId1: z.string(),
    vssId2: z.string(),
    // The pushing client's edit time. An import without one counts as
    // an edit made now.
    editedAt: z.string().optional(),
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

export type ExportData = z.input<typeof exportDataSchema>;

/** A video as the server stores it, which pull and the video list return */
export interface ServerVideo {
  id: number;
  youtubeId: string;
  title: string;
  channelName: string;
  channelId: string;
  duration: number;
  language1: string;
  language2: string;
  vssId1: string;
  vssId2: string;
  editedAt: string;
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
