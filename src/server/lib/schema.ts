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
import type { NewCardOrder, ReviewCardOrder } from "../../lib/scheduling.ts";

/** The current time to the second, the format `utcDatetime` columns hold */
export const DATETIME_NOW = sql`(datetime('now'))`;

/**
 * The current time as an ISO string to the millisecond, the same as
 * `new Date().toISOString()`, the format `editedAt` and the review tables hold
 */
export const ISO_NOW = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const utcDatetime = customType<{ data: string; driverData: string }>({
  dataType() {
    return "text";
  },
  fromDriver(value) {
    return value.replace(" ", "T") + ".000Z";
  },
});

export const usersTable = sqliteTable("users", {
  id: int().primaryKey({ autoIncrement: true }),
  username: text().notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: utcDatetime("created_at").notNull().default(DATETIME_NOW),
});

export const videosTable = sqliteTable(
  "videos",
  {
    id: int().primaryKey({ autoIncrement: true }),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    youtubeId: text("youtube_id").notNull(),
    title: text().notNull(),
    channelName: text("channel_name").notNull().default(""),
    channelId: text("channel_id").notNull().default(""),
    duration: int().notNull().default(0),
    vssId1: text("vss_id1").notNull(),
    vssId2: text("vss_id2").notNull(),
    createdAt: utcDatetime("created_at").notNull().default(DATETIME_NOW),
    updatedAt: utcDatetime("updated_at").notNull().default(DATETIME_NOW),
    // Plain text, because it holds ISO strings to the millisecond, and
    // utcDatetime assumes the second-precision format of datetime('now').
    // TODO: write the other timestamps in this format too, and drop utcDatetime.
    editedAt: text("edited_at").notNull(),
    archivedAt: text("archived_at"),
  },
  (t) => [
    unique().on(t.userId, t.youtubeId),
    index("idx_videos_user").on(t.userId),
  ],
);

export const captionsTable = sqliteTable(
  "captions",
  {
    id: int().primaryKey({ autoIncrement: true }),
    videoId: int("video_id")
      .notNull()
      .references(() => videosTable.id, { onDelete: "cascade" }),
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

export const bookmarksTable = sqliteTable(
  "bookmarks",
  {
    // Set by the client that creates the bookmark, so it stays the same across
    // pushes and pulls. Bookmarks from before client ids keep integer ids as text.
    id: text().primaryKey(),
    videoId: int("video_id")
      .notNull()
      .references(() => videosTable.id, { onDelete: "cascade" }),
    captionId: int("caption_id").references(() => captionsTable.id, {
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
    createdAt: utcDatetime("created_at").notNull().default(DATETIME_NOW),
  },
  (t) => [
    index("idx_bookmarks_video").on(t.videoId),
    index("idx_bookmarks_caption").on(t.captionId),
  ],
);

export const decksTable = sqliteTable(
  "decks",
  {
    id: text().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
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
    reviewCardOrder: text("review_card_order")
      .notNull()
      .$type<ReviewCardOrder>()
      .default("due"),
    newCardOrder: text("new_card_order")
      .notNull()
      .$type<NewCardOrder>()
      .default("added"),
    createdAt: text("created_at").notNull().default(ISO_NOW),
    updatedAt: text("updated_at").notNull().default(ISO_NOW),
  },
  (t) => [index("idx_decks_user").on(t.userId)],
);

export const cardsTable = sqliteTable(
  "cards",
  {
    id: text().primaryKey(),
    deckId: text("deck_id")
      .notNull()
      .references(() => decksTable.id, { onDelete: "cascade" }),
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
    // The key of the random new card order. The migration's default of 0 is
    // left out here, so every insert draws one.
    position: real().notNull(),
    createdAt: text("created_at").notNull().default(ISO_NOW),
    updatedAt: text("updated_at").notNull().default(ISO_NOW),
  },
  (t) => [
    unique().on(t.deckId, t.bookmarkId),
    index("idx_cards_deck_state_due").on(t.deckId, t.state, t.due),
    index("idx_cards_deck_state_position").on(t.deckId, t.state, t.position),
  ],
);

export const reviewLogsTable = sqliteTable(
  "review_logs",
  {
    id: text().primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cardsTable.id, { onDelete: "cascade" }),
    deckId: text("deck_id")
      .notNull()
      .references(() => decksTable.id, { onDelete: "cascade" }),
    rating: int().notNull(),
    reviewedAt: text("reviewed_at").notNull(),
    // Time on each side while the page was visible, null for reviews the
    // study page didn't time, such as imported histories
    frontMs: int("front_ms"),
    backMs: int("back_ms"),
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
