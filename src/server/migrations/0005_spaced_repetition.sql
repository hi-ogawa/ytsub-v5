-- The server derives the user's study day from this IANA name, such as
-- 'Asia/Tokyo', which clients send at login.
ALTER TABLE users ADD COLUMN time_zone TEXT NOT NULL DEFAULT 'UTC';

-- Option defaults are Anki's deck option defaults. Steps are ts-fsrs step
-- strings in a JSON array.
CREATE TABLE decks (
  id TEXT PRIMARY KEY NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  new_per_day INTEGER NOT NULL DEFAULT 20,
  reviews_per_day INTEGER NOT NULL DEFAULT 200,
  learning_steps TEXT NOT NULL DEFAULT '["1m","10m"]',
  relearning_steps TEXT NOT NULL DEFAULT '["10m"]',
  desired_retention REAL NOT NULL DEFAULT 0.9,
  learn_ahead_minutes INTEGER NOT NULL DEFAULT 20,
  next_day_starts_at INTEGER NOT NULL DEFAULT 4,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_decks_user ON decks(user_id);

-- The scheduler state is ts-fsrs's card, with timestamps as ISO strings to the
-- millisecond, so they compare as text. bookmark_id has no foreign key, so a
-- push that deletes and re-inserts a bookmark leaves its card in place.
CREATE TABLE cards (
  id TEXT PRIMARY KEY NOT NULL,
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  bookmark_id TEXT NOT NULL,
  state INTEGER NOT NULL DEFAULT 0,
  due TEXT NOT NULL,
  stability REAL NOT NULL DEFAULT 0,
  difficulty REAL NOT NULL DEFAULT 0,
  scheduled_days REAL NOT NULL DEFAULT 0,
  learning_step INTEGER NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  last_review TEXT,
  UNIQUE(deck_id, bookmark_id)
);

-- Serves the queue: each card state is a range ordered by due.
CREATE INDEX idx_cards_deck_state_due ON cards(deck_id, state, due);

-- The columns before the review are ts-fsrs's review log, which is what its
-- rollback takes. deck_id lets today's counts read only today's logs, from
-- the index alone, since it also holds state.
CREATE TABLE review_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  reviewed_at TEXT NOT NULL,
  state INTEGER NOT NULL,
  due TEXT NOT NULL,
  stability REAL NOT NULL,
  difficulty REAL NOT NULL,
  scheduled_days REAL NOT NULL,
  learning_step INTEGER NOT NULL,
  last_review TEXT,
  state_after INTEGER NOT NULL,
  due_after TEXT NOT NULL,
  stability_after REAL NOT NULL,
  difficulty_after REAL NOT NULL
);

CREATE INDEX idx_review_logs_deck_reviewed ON review_logs(deck_id, reviewed_at, state);

CREATE INDEX idx_review_logs_card ON review_logs(card_id);
