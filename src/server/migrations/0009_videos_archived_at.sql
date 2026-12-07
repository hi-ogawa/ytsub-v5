-- When the user set the video aside, which leaves it out of lists. Owned by
-- the server, so push and pull keep it and it doesn't change edited_at.
ALTER TABLE videos ADD COLUMN archived_at TEXT;
