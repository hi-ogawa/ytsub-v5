/**
 * A position for a card created now, for the random new card order, which
 * introduces the new card with the smallest position. The cursor is the
 * largest position among the deck's cards that are no longer new.
 *
 * Each card draws `cursor + Exp(1)`. The exponential is memoryless, so the
 * positions of the cards still waiting are independent Exp(1) draws above the
 * cursor too, and a card created now lands at a uniform place among them.
 * A uniform key drawn from `(cursor, 1)` would follow the same model, but the
 * room above the cursor shrinks with every introduction until keys tie, while
 * here the cursor grows by about `1 / waiting cards` per introduction.
 */
export function drawNewCardPosition({ cursor }: { cursor: number }) {
  return cursor - Math.log(1 - Math.random());
}
