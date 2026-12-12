/**
 * A position for a card created now, for the random new card order, which
 * introduces the new card with the smallest position. The cursor is the
 * largest position among the deck's cards that are no longer new, and drawing
 * `cursor + Exp(1)` puts the card at a uniform place among the cards waiting.
 * See docs/concepts/random-new-card-order.md.
 */
export function drawNewCardPosition({ cursor }: { cursor: number }) {
  return cursor - Math.log(1 - Math.random());
}
