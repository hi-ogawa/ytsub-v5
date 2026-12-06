-- users, videos, and bookmarks timestamps move from datetime('now')'s
-- 'YYYY-MM-DD HH:MM:SS' to ISO strings to the millisecond, the format every
-- other timestamp uses, so they compare as text with each other.
--
-- SQLite can't change a column default in place, so the tables are rebuilt.
-- D1 keeps foreign keys on, and dropping a table deletes its rows first, which
-- runs ON DELETE CASCADE even with deferred foreign keys. Dropping the old
-- users would then empty every other table, so all seven tables are rebuilt:
-- the new tables reference each other by their _new names, the old ones are
-- dropped children first, and renaming a new table rewrites the references to
-- it in the others.

CREATE TABLE users_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE videos_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users_new(id) ON DELETE CASCADE,
  youtube_id TEXT NOT NULL,
  title TEXT NOT NULL,
  channel_name TEXT NOT NULL DEFAULT '',
  channel_id TEXT NOT NULL DEFAULT '',
  duration INTEGER NOT NULL DEFAULT 0,
  vss_id1 TEXT NOT NULL DEFAULT '',
  vss_id2 TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  edited_at TEXT NOT NULL,
  UNIQUE(user_id, youtube_id)
);

CREATE TABLE captions_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL REFERENCES videos_new(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  begin REAL NOT NULL,
  end REAL NOT NULL,
  text1 TEXT NOT NULL DEFAULT '',
  text2 TEXT NOT NULL DEFAULT '',
  UNIQUE(video_id, idx)
);

CREATE TABLE bookmarks_new (
  id TEXT PRIMARY KEY NOT NULL,
  video_id INTEGER NOT NULL REFERENCES videos_new(id) ON DELETE CASCADE,
  caption_id INTEGER REFERENCES captions_new(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  side INTEGER NOT NULL DEFAULT 0,
  offset INTEGER NOT NULL DEFAULT 0,
  translation TEXT NOT NULL DEFAULT '',
  context TEXT NOT NULL DEFAULT '',
  timestamp REAL NOT NULL DEFAULT 0,
  etymology TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE decks_new (
  id TEXT PRIMARY KEY NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users_new(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  new_per_day INTEGER NOT NULL DEFAULT 20,
  reviews_per_day INTEGER NOT NULL DEFAULT 200,
  learning_steps TEXT NOT NULL DEFAULT '["1m","10m"]',
  relearning_steps TEXT NOT NULL DEFAULT '["10m"]',
  desired_retention REAL NOT NULL DEFAULT 0.9,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE cards_new (
  id TEXT PRIMARY KEY NOT NULL,
  deck_id TEXT NOT NULL REFERENCES decks_new(id) ON DELETE CASCADE,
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
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(deck_id, bookmark_id)
);

CREATE TABLE review_logs_new (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL REFERENCES cards_new(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES decks_new(id) ON DELETE CASCADE,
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

INSERT INTO users_new (id, username, password_hash, created_at)
SELECT id, username, password_hash, replace(created_at, ' ', 'T') || '.000Z'
FROM users;

INSERT INTO videos_new (
  id, user_id, youtube_id, title, channel_name, channel_id, duration, vss_id1,
  vss_id2, created_at, updated_at, edited_at
)
SELECT
  id, user_id, youtube_id, title, channel_name, channel_id, duration, vss_id1,
  vss_id2, replace(created_at, ' ', 'T') || '.000Z',
  replace(updated_at, ' ', 'T') || '.000Z', edited_at
FROM videos;

INSERT INTO captions_new (id, video_id, idx, begin, end, text1, text2)
SELECT id, video_id, idx, begin, end, text1, text2
FROM captions;

INSERT INTO bookmarks_new (
  id, video_id, caption_id, text, side, offset, translation, context,
  timestamp, etymology, notes, created_at
)
SELECT
  id, video_id, caption_id, text, side, offset, translation, context,
  timestamp, etymology, notes, replace(created_at, ' ', 'T') || '.000Z'
FROM bookmarks;

INSERT INTO decks_new (
  id, user_id, name, new_per_day, reviews_per_day, learning_steps,
  relearning_steps, desired_retention, created_at, updated_at
)
SELECT
  id, user_id, name, new_per_day, reviews_per_day, learning_steps,
  relearning_steps, desired_retention, created_at, updated_at
FROM decks;

INSERT INTO cards_new (
  id, deck_id, bookmark_id, state, due, stability, difficulty, scheduled_days,
  learning_step, reps, lapses, last_review, created_at, updated_at
)
SELECT
  id, deck_id, bookmark_id, state, due, stability, difficulty, scheduled_days,
  learning_step, reps, lapses, last_review, created_at, updated_at
FROM cards;

INSERT INTO review_logs_new (
  id, card_id, deck_id, rating, reviewed_at, state, due, stability,
  difficulty, scheduled_days, learning_step, last_review, state_after,
  due_after, stability_after, difficulty_after
)
SELECT
  id, card_id, deck_id, rating, reviewed_at, state, due, stability,
  difficulty, scheduled_days, learning_step, last_review, state_after,
  due_after, stability_after, difficulty_after
FROM review_logs;

-- Copying rows sets each sequence to the largest copied id, which is lower
-- than the old one when the newest rows were deleted. Clients keep server
-- video ids, so deleted ids stay unused.
UPDATE sqlite_sequence
SET seq = (SELECT old.seq FROM sqlite_sequence AS old WHERE old.name = 'users')
WHERE name = 'users_new';

UPDATE sqlite_sequence
SET seq = (SELECT old.seq FROM sqlite_sequence AS old WHERE old.name = 'videos')
WHERE name = 'videos_new';

UPDATE sqlite_sequence
SET seq = (SELECT old.seq FROM sqlite_sequence AS old WHERE old.name = 'captions')
WHERE name = 'captions_new';

DROP TABLE review_logs;
DROP TABLE cards;
DROP TABLE decks;
DROP TABLE bookmarks;
DROP TABLE captions;
DROP TABLE videos;
DROP TABLE users;

ALTER TABLE users_new RENAME TO users;
ALTER TABLE videos_new RENAME TO videos;
ALTER TABLE captions_new RENAME TO captions;
ALTER TABLE bookmarks_new RENAME TO bookmarks;
ALTER TABLE decks_new RENAME TO decks;
ALTER TABLE cards_new RENAME TO cards;
ALTER TABLE review_logs_new RENAME TO review_logs;

CREATE INDEX idx_videos_user ON videos(user_id);
CREATE INDEX idx_captions_video ON captions(video_id);
CREATE INDEX idx_bookmarks_video ON bookmarks(video_id);
CREATE INDEX idx_bookmarks_caption ON bookmarks(caption_id);
CREATE INDEX idx_decks_user ON decks(user_id);
CREATE INDEX idx_cards_deck_state_due ON cards(deck_id, state, due);
CREATE INDEX idx_review_logs_deck_reviewed ON review_logs(deck_id, reviewed_at, state);
CREATE INDEX idx_review_logs_card ON review_logs(card_id);
