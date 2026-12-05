import { sql } from "drizzle-orm";
import {
  customType,
  index,
  int,
  real,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";
import type { State, StepUnit } from "ts-fsrs";

const utcDatetime = customType<{ data: string; driverData: string }>({
  dataType() {
    return "text";
  },
  fromDriver(value) {
    return value.replace(" ", "T") + ".000Z";
  },
});

export const users = sqliteTable("users", {
  id: int().primaryKey({ autoIncrement: true }),
  username: text().notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: utcDatetime("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const videos = sqliteTable(
  "videos",
  {
    id: int().primaryKey({ autoIncrement: true }),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    youtubeId: text("youtube_id").notNull(),
    title: text().notNull(),
    channelName: text("channel_name").notNull().default(""),
    channelId: text("channel_id").notNull().default(""),
    duration: int().notNull().default(0),
    // The app no longer reads these. They stay until a migration drops them,
    // and are filled here because the columns have no database default.
    language1: text()
      .notNull()
      .$defaultFn(() => ""),
    language2: text()
      .notNull()
      .$defaultFn(() => ""),
    vssId1: text("vss_id1").notNull(),
    vssId2: text("vss_id2").notNull(),
    createdAt: utcDatetime("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: utcDatetime("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    // Plain text, because it holds ISO strings to the millisecond, and
    // utcDatetime assumes the second-precision format of datetime('now').
    // TODO: write the other timestamps in this format too, and drop utcDatetime.
    editedAt: text("edited_at").notNull(),
  },
  (t) => [
    unique().on(t.userId, t.youtubeId),
    index("idx_videos_user").on(t.userId),
  ],
);

export const captions = sqliteTable(
  "captions",
  {
    id: int().primaryKey({ autoIncrement: true }),
    videoId: int("video_id")
      .notNull()
      .references(() => videos.id, { onDelete: "cascade" }),
    idx: int().notNull(),
    begin: real().notNull(),
    end: real().notNull(),
    text1: text().notNull().default(""),
    text2: text().notNull().default(""),
  },
  (t) => [
    unique().on(t.videoId, t.idx),
    index("idx_captions_video").on(t.videoId),
  ],
);

export const bookmarks = sqliteTable(
  "bookmarks",
  {
    // Set by the client that creates the bookmark, so it stays the same across
    // pushes and pulls. Bookmarks from before client ids keep integer ids as text.
    id: text().primaryKey(),
    videoId: int("video_id")
      .notNull()
      .references(() => videos.id, { onDelete: "cascade" }),
    captionId: int("caption_id").references(() => captions.id, {
      onDelete: "set null",
    }),
    text: text().notNull(),
    side: int().notNull().default(0),
    offset: int().notNull().default(0),
    translation: text().notNull().default(""),
    context: text().notNull().default(""),
    timestamp: real().notNull().default(0),
    etymology: text().notNull().default(""),
    notes: text().notNull().default(""),
    createdAt: utcDatetime("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index("idx_bookmarks_video").on(t.videoId),
    index("idx_bookmarks_caption").on(t.captionId),
  ],
);

/** The current time as an ISO string to the millisecond, the format the review tables use */
const ISO_NOW_DEFAULT = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const decks = sqliteTable(
  "decks",
  {
    id: text().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    newPerDay: int("new_per_day").notNull().default(20),
    reviewsPerDay: int("reviews_per_day").notNull().default(200),
    learningSteps: text("learning_steps", { mode: "json" })
      .notNull()
      .$type<StepUnit[]>()
      .default(["1m", "10m"]),
    relearningSteps: text("relearning_steps", { mode: "json" })
      .notNull()
      .$type<StepUnit[]>()
      .default(["10m"]),
    desiredRetention: real("desired_retention").notNull().default(0.9),
    createdAt: text("created_at").notNull().default(ISO_NOW_DEFAULT),
    updatedAt: text("updated_at").notNull().default(ISO_NOW_DEFAULT),
  },
  (t) => [index("idx_decks_user").on(t.userId)],
);

export const cards = sqliteTable(
  "cards",
  {
    id: text().primaryKey(),
    deckId: text("deck_id")
      .notNull()
      .references(() => decks.id, { onDelete: "cascade" }),
    // No foreign key, so a push that re-inserts the bookmark keeps the card.
    bookmarkId: text("bookmark_id").notNull(),
    state: int().notNull().$type<State>().default(0),
    due: text().notNull(),
    stability: real().notNull().default(0),
    difficulty: real().notNull().default(0),
    scheduledDays: real("scheduled_days").notNull().default(0),
    learningStep: int("learning_step").notNull().default(0),
    reps: int().notNull().default(0),
    lapses: int().notNull().default(0),
    lastReview: text("last_review"),
    createdAt: text("created_at").notNull().default(ISO_NOW_DEFAULT),
    updatedAt: text("updated_at").notNull().default(ISO_NOW_DEFAULT),
  },
  (t) => [
    unique().on(t.deckId, t.bookmarkId),
    index("idx_cards_deck_state_due").on(t.deckId, t.state, t.due),
  ],
);

export const reviewLogs = sqliteTable(
  "review_logs",
  {
    id: text().primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    deckId: text("deck_id")
      .notNull()
      .references(() => decks.id, { onDelete: "cascade" }),
    rating: int().notNull(),
    reviewedAt: text("reviewed_at").notNull(),
    // The card before the review, as ts-fsrs's review log holds it
    state: int().notNull().$type<State>(),
    due: text().notNull(),
    stability: real().notNull(),
    difficulty: real().notNull(),
    scheduledDays: real("scheduled_days").notNull(),
    learningStep: int("learning_step").notNull(),
    lastReview: text("last_review"),
    stateAfter: int("state_after").notNull().$type<State>(),
    dueAfter: text("due_after").notNull(),
    stabilityAfter: real("stability_after").notNull(),
    difficultyAfter: real("difficulty_after").notNull(),
  },
  (t) => [
    index("idx_review_logs_deck_reviewed").on(t.deckId, t.reviewedAt, t.state),
    index("idx_review_logs_card").on(t.cardId),
  ],
);
