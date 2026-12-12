-- The random new card order sorts by position. Cards that are no longer new
-- keep 0, so each deck's cursor starts at 0, and the new cards waiting draw
-- Exp(1) keys above it, as a card created later does.
ALTER TABLE cards ADD COLUMN position REAL NOT NULL DEFAULT 0;
-- The uniform u keeps 53 of random()'s 64 bits, as Math.random() does, so it
-- is an exact double in [0, 1 - 2^-53] and 1 - u never rounds to 0.
UPDATE cards
SET position = -ln(1 - ((random() >> 11) / 9007199254740992.0 + 0.5))
WHERE state = 0;
DROP INDEX IF EXISTS idx_cards_deck_state_id;
CREATE INDEX IF NOT EXISTS idx_cards_deck_state_position ON cards(deck_id, state, position);
