# Random New Card Order

A deck with the random new card order introduces its new cards in a shuffled order, and new cards keep arriving while the deck is studied, as the learner bookmarks more lines. For the order to stay random, every card waiting should be equally likely to come next, whenever it was added. This document derives what that asks of each card's sort key, why a card's random id fails it, and why the [scheduler](../../src/server/lib/scheduling.ts) instead stores a position drawn as the cursor plus an exponential.

## Sweep a Cursor Through the Keys

Each card has a key, drawn independently from one distribution, and the queue introduces the waiting card with the smallest key. Taking the smallest key every time sweeps a **cursor** $c$ upward, the largest key among the cards already introduced. The waiting cards are exactly those with keys above $c$, and that is all the scheduler knows about them, so each waiting key is an independent draw from the key's distribution conditioned on $X>c$.

**An added card is fair exactly when it draws from that same conditional distribution.** Its key and the $M$ waiting keys are then $M+1$ independent draws from one distribution, so every order of them is equally likely, and

$$
P(\text{added card comes next})=\frac{1}{M+1}.
$$

A card that draws from any other distribution lands systematically ahead of the waiting cards or behind them.

## See Why Random Ids Favor Added Cards

The random order used to sort by card id, a random UUID, which acts as a key uniform on $(0,1)$. The cursor then sits near the share $t$ of the original cards already introduced. An added card draws from all of $(0,1)$ rather than from $(c,1)$. Below the cursor it has the smallest key left and comes next, and above it it lands at a uniform place among the waiting cards:

$$
P(\text{added card comes next})=t+(1-t)\cdot\frac{1}{M+1}.
$$

**The bias grows as the deck matures.** Halfway through a deck with 50 cards waiting, an added card comes next with probability 0.51 rather than 0.02. Late in a deck the order behaves like newest first, and the cards already waiting are pushed back by every new batch.

## Draw Above the Cursor

Drawing the added card's key from $(c,1)$ instead gives it the conditional distribution the waiting cards have. Each card stores its key, and the cursor is the largest stored key among the deck's cards that are no longer new. The cursor is read from the cards rather than stored, so undoing a rating, which returns the card to new, moves the cursor back with it.

## Run Out of Room Near 1

The smallest of $M$ keys uniform on $(c,1)$ sits on average $(1-c)/(M+1)$ above the cursor, so each introduction shrinks the room above the cursor by that fraction. After $K$ introductions with a steady backlog of $M$,

$$
1-c\approx\left(1-\frac{1}{M+1}\right)^K\approx e^{-K/M}.
$$

**The room shrinks toward 1, where doubles are a fixed distance apart.** Doubles just below 1 are $2^{-53}$ apart, so the room holds about $2^{53}e^{-K/M}$ distinct keys. Keys start to tie once that is fewer than the $M$ cards that need distinct keys:

$$
2^{53}e^{-K/M}\lt M\quad\Longleftrightarrow\quad\frac{K}{M}\gt53\ln2-\ln M.
$$

For a backlog of 20, that's $K/M\approx34$, or 674 introductions, and a simulation saw its first tie after 632. The limit depends only on the ratio of introductions to backlog, so studying 20 new cards a day against a steady backlog of 20 ties within about a month, and against a backlog of 1000, within about five years. The statistics are right, but the coordinate can't hold them.

## Keep the Room's Shape at Every Cursor

The room runs out because the distribution above the cursor looks different at every cursor. It would last forever if the distribution above any cursor were the distribution above 0, shifted by $c$. With the survival function $S(x)=P(X>x)$, that asks

$$
P(X>c+x\mid X>c)=P(X>x)\quad\Longleftrightarrow\quad S(c+x)=S(c)\cdot S(x),
$$

whose only monotone solutions are $S(x)=e^{-\lambda x}$. **The key must be exponential**, and the property is the one the exponential is known for, **memorylessness**. With $\lambda=1$, drawing above the cursor is the cursor plus an ordinary draw, which inverting $S$ gives in closed form:

$$
X=c+\text{Exp}(1)=c-\ln(1-U),\qquad U\sim\text{Uniform}[0,1).
$$

`Math.random()` is in $[0,1)$, so $1-U$ is never 0.

## Read It as the Same Order in Another Coordinate

The map $x=-\ln(1-u)$ is increasing and carries a uniform $u$ to an $\text{Exp}(1)$ key, so sorting by $x$ gives exactly the order sorting by $u$ would, and the probabilities above are unchanged. Only the numbers stored and computed change. The shrinking room $1-c$ in $u$ becomes a cursor in $x$ that moves up by the mean of the smallest of $M$ exponentials, $1/M$, per introduction. After $K$ introductions the cursor is near $K/M$, while waiting keys are about $1/M$ apart. Doubles near $K/M$ are about $K/M\cdot2^{-52}$ apart, so keys tie only once $K$ nears $2^{52}$.

![Distinct doubles in one unit of room above the cursor, on a log scale, against introductions per card waiting. For a uniform key, the count falls in a straight line from 2^53 and drops below a backlog of 20 at K/M of about 34. For an exponential key, it stays near 10^15 across the whole range](images/random-new-card-order-precision.svg)

**Storing in the new coordinate isn't enough; the draw must happen there too.** The table compares ways to store and draw a key, which all give the same order in exact arithmetic:

| Key stored | Added key drawn as                       | Statistics         | Precision                                   |
| ---------- | ---------------------------------------- | ------------------ | ------------------------------------------- |
| $u$        | $\text{Uniform}(0,1)$                    | Favors added cards | Fine                                        |
| $u$        | $\text{Uniform}(c,1)$                    | Fair               | Ties after about $34\cdot M$ introductions  |
| $g(u)$     | $g\big(\text{Uniform}(g^{-1}(c),1)\big)$ | Fair               | Ties as before, since $g^{-1}(c)$ is near 1 |
| $x$        | $c+\text{Exp}(1)$                        | Fair               | Fine                                        |

An increasing map $g$ in general only moves the storage, since its draw passes back through $u$. Memorylessness is what lets the exponential draw above the cursor without ever computing where the cursor sits in $u$.

## Place Cards That Arrive Already Reviewed

A card imported with review history isn't new, so its position counts toward the cursor. It takes the cursor itself as its position. Drawing above the cursor would raise the cursor past cards still waiting, and every card added later would then land behind them.

When positions were introduced, cards that were no longer new got 0, so each deck's cursor started at 0, and the new cards waiting drew $\text{Exp}(1)$ from there, as a card added at that moment would.

## References

- [Random new card order favors cards added after study has started](https://github.com/hi-ogawa/ytsub-v5/issues/798), the analysis, simulations, and alternatives, including Anki's daily reshuffle
- [Memorylessness](https://en.wikipedia.org/wiki/Memorylessness) (Wikipedia), the property and why the exponential is the only continuous distribution with it

## Appendix: Study Several Decks as One Queue

Each deck sweeps its own cursor, so the argument holds for a deck studied on its own. A queue that merges several decks would compare keys swept to different cursors, and the deck studied least on its own would have the lowest keys and drain first. Memorylessness makes each deck's waiting keys $\text{Exp}(1)$ above its own cursor, so sorting by a key minus its deck's cursor restores a fair merge. A deck tree would then need a cursor at every level, and the queue would read every deck's next card rather than one index row.
