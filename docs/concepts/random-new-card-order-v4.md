# Random New Card Order

A deck with the random new card order keeps its waiting cards, those created but not yet studied, in a shuffled order, and study takes cards from the front. Cards keep being created while the deck is studied, as the learner bookmarks more lines, and each one has to join the order. This document derives where a created card should land for the order to stay random, and why the [scheduler](../../src/server/lib/scheduling.ts) gives each card a key drawn as the cursor plus an exponential.

Two counts carry the whole analysis: $D$ cards done, already taken from the front, and $W$ new cards, those waiting including one just created.

## Order Cards by a Random Key

Each card has a key, stored as its `position`, and the order is the cards sorted by key. A card created later has to land at a uniform rank among the new cards for the order to stay random:

$$
P_\text{fair}(\text{front})=\frac{1}{W}.
$$

A key drawn from one fixed distribution at creation breaks this. With keys uniform on $(0,1)$, the cards done are always the smallest keys, so the boundary between done and waiting sits at about the share done, and a card created now lands below it, at the front, with about that probability:

$$
P_\text{fixed}(\text{front})\approx\frac{D}{D+W}.
$$

Halfway through a deck with 50 new cards, that's 0.5 rather than 0.02. Late in a deck the order acts like most recently created first.

![100 cards with keys uniform on 0 to 1. Halfway through, the 50 smallest keys are done, below a boundary with the 50 waiting cards. A key fixed at creation draws from the whole range, so about half the time it lands below the boundary, at the front](images/random-new-card-order-fixed.svg)

## Insert a Created Card Above the Cards Done

That boundary is the **cursor** $c$, the largest key among the cards done. All that is known about a waiting key is that it lies above $c$, so the waiting keys are independent draws from the key's distribution conditioned on $X>c$. **A card created now lands at a uniform rank exactly when it draws its key from that same conditional distribution**, since its key and the waiting keys are then independent draws from one distribution. With uniform keys, that's $\text{Uniform}(c,1)$.

![The same 50 done and 50 waiting cards, with the boundary named the cursor c. A key drawn above the cursor lands only among the waiting cards, at any of the 51 ranks with probability 1/51 each](images/random-new-card-order-above-cursor.svg)

The cursor is read from the cards, as the largest key among the deck's cards that are no longer new, so undoing a rating, which makes the card new again, moves the cursor back with it.

The draw is fair, but it runs out of room. The smallest of $W$ keys uniform on $(c,1)$ sits about $1/W$ of the room above the cursor, so each card done shrinks the room by that fraction, and with $W$ steady,

$$
1-c\approx e^{-D/W}.
$$

**The room shrinks toward 1, where doubles are a fixed $2^{-53}$ apart.** It holds about $2^{53}e^{-D/W}$ distinct keys, fewer than the $W$ waiting cards that need them once $D/W\gt53\ln2-\ln W$, which is about 34 for 20 cards waiting. A simulation saw its first tie after 632 cards done. Studying 20 new cards a day, a deck with 20 cards steadily waiting ties within about a month, and one with 1000 waiting within about five years.

## Choose an Exponential Key So Insertion Stays Precise

The room runs out because the distribution above the cursor changes as the cursor moves. It would never run out if the distribution above any cursor were the distribution above 0, shifted by $c$. With the survival function $S(x)=P(X>x)$, that asks

$$
P(X>c+x\mid X>c)=P(X>x)\quad\Longleftrightarrow\quad S(c+x)=S(c)\cdot S(x),
$$

whose only monotone solutions are $S(x)=e^{-\lambda x}$. **The key must be exponential**, the distribution known for this **memorylessness**. With $\lambda=1$, the fair draw is the cursor plus an ordinary draw, which inverting $S$ gives in closed form:

$$
X=c+\text{Exp}(1)=c-\ln(1-U),\qquad U\sim\text{Uniform}[0,1).
$$

The smallest of $W$ exponentials sits about $1/W$ above the cursor, so the cursor grows to about $D/W$ while waiting keys stay about $1/W$ apart. Doubles there are about $D/W\cdot2^{-52}$ apart, so keys tie only once $D$ nears $2^{52}$.

![Distinct doubles in one unit of room above the cursor, on a log scale, against cards done per waiting card. For a uniform key, the count falls in a straight line from 2^53 and drops below 20 waiting cards at D/W of about 34. For an exponential key, it stays near 10^15 across the whole range](images/random-new-card-order-precision.svg)

**This is the uniform scheme in another coordinate.** The map $x=-\ln(1-u)$ is increasing and carries a uniform $u$ to an $\text{Exp}(1)$ key, so the order and every probability above are unchanged, and only the numbers stored and computed differ. The uniform room $e^{-D/W}$ becomes the exponential cursor $D/W$. Both the storage and the draw have to change: storing $g(u)$ for another increasing $g$ would still draw through $g^{-1}(c)$, which is near 1. The exponential's draw never refers to where the cursor sits on $(0,1)$.

## Place Imported Reviewed Cards at the Cursor

A card imported with review history is created no longer new, so the cursor reads its key without the card ever being taken from the order. It takes the cursor itself as its key. Drawing above the cursor would raise the cursor past cards still waiting, and every card created later would land behind them.

## References

- [Random new card order favors cards added after study has started](https://github.com/hi-ogawa/ytsub-v5/issues/798), the analysis, simulations, and alternatives, including Anki's daily reshuffle and how this approach fits deck groups
- [Memorylessness](https://en.wikipedia.org/wiki/Memorylessness) (Wikipedia), the property and why the exponential is the only continuous distribution with it
