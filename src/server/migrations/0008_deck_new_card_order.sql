ALTER TABLE decks ADD COLUMN new_card_order TEXT NOT NULL DEFAULT 'added';
-- The random order picks the first new card by id
CREATE INDEX IF NOT EXISTS idx_cards_deck_state_id ON cards(deck_id, state, id);
