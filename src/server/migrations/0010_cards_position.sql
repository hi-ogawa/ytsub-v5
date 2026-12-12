-- The random new card order sorts by position. Cards that are no longer new
-- keep 0, so each deck's cursor starts at 0, and the new cards waiting draw
-- Exp(1) keys above it, as a card created later does.
ALTER TABLE cards ADD COLUMN position REAL NOT NULL DEFAULT 0;
UPDATE cards
SET position = -ln(1 - (random() / 18446744073709551616.0 + 0.5))
WHERE state = 0;
DROP INDEX IF EXISTS idx_cards_deck_state_id;
CREATE INDEX IF NOT EXISTS idx_cards_deck_state_position ON cards(deck_id, state, position);
