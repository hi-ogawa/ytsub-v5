-- Clients own bookmark ids, so the key becomes TEXT. SQLite can't change a
-- column type in place, so the table is rebuilt, and existing rows keep their
-- integer ids as text, which synced local copies already hold.
CREATE TABLE bookmarks_new (
  id TEXT PRIMARY KEY NOT NULL,
  video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  caption_id INTEGER REFERENCES captions(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  side INTEGER NOT NULL DEFAULT 0,
  offset INTEGER NOT NULL DEFAULT 0,
  translation TEXT NOT NULL DEFAULT '',
  context TEXT NOT NULL DEFAULT '',
  timestamp REAL NOT NULL DEFAULT 0,
  etymology TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO bookmarks_new (
  id, video_id, caption_id, text, side, offset, translation, context,
  timestamp, etymology, notes, created_at
)
SELECT
  CAST(id AS TEXT), video_id, caption_id, text, side, offset, translation,
  context, timestamp, etymology, notes, created_at
FROM bookmarks;

DROP TABLE bookmarks;

ALTER TABLE bookmarks_new RENAME TO bookmarks;

CREATE INDEX idx_bookmarks_video ON bookmarks(video_id);

-- Deleting a caption sets its bookmarks' caption_id to NULL, and without this
-- index SQLite scans every bookmark for each deleted caption.
CREATE INDEX idx_bookmarks_caption ON bookmarks(caption_id);
