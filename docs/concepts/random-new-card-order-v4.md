# Random New Card Order

A deck with the random new card order keeps its waiting cards, those created but not yet studied, in a shuffled order, and study takes cards from the front. Cards keep being created while the deck is studied, as the learner bookmarks more lines, and each one has to join the order. This document derives where a created card should land for the order to stay random, and why the [scheduler](../../src/server/lib/scheduling.ts) gives each card a key drawn as the cursor plus an exponential.

## Order Cards by a Random Key

Each card has a key, stored as its `position`, and the order is the cards sorted by key. Taking cards from the front sweeps a **cursor** $c$ upward, the largest key among the cards already taken. All that is known about a waiting key is that it lies above $c$, so the waiting keys are independent draws from the key's distribution conditioned on $X>c$, and their order is uniformly random.

**The order stays random exactly when a card created now draws its key from that same conditional distribution.** Its key and the $M$ waiting keys are then $M+1$ independent draws from one distribution, every order of them is equally likely, and the card lands at each rank with the same probability:

$$
P(\text{rank }r)=\frac{1}{M+1},\qquad r=0,\dots,M.
$$

A key drawn from one fixed distribution at creation, whatever the cursor, breaks this. With keys uniform on $(0,1)$, the cursor sits near the share $t$ of the cards created before study that have been taken, and a card created now draws from all of $(0,1)$. Below the cursor it lands at the front, so

$$
P(\text{rank }0)=t+(1-t)\cdot\frac{1}{M+1},
$$

which halfway through a deck with 50 cards waiting is 0.51 rather than 0.02. Late in a deck the order acts like most recently created first.

## Insert a Created Card at a Uniform Rank

With uniform keys, the fair draw is $\text{Uniform}(c,1)$. The cursor is read from the cards, as the largest key among the deck's cards that are no longer new, so undoing a rating, which makes the card new again, moves the cursor back with it.

The draw is fair, but it runs out of room. The smallest of $M$ keys uniform on $(c,1)$ sits on average $(1-c)/(M+1)$ above the cursor, so each card taken shrinks the room above it by that fraction. After $K$ cards taken with $M$ cards steadily waiting,

$$
1-c\approx\left(1-\frac{1}{M+1}\right)^K\approx e^{-K/M}.
$$

**The room shrinks toward 1, where doubles are a fixed $2^{-53}$ apart.** It holds about $2^{53}e^{-K/M}$ distinct keys, fewer than the $M$ waiting cards that need them once $K/M\gt53\ln2-\ln M$, which is about 34 for 20 cards waiting. A simulation saw its first tie after 632 cards taken. Studying 20 new cards a day, a deck with 20 cards steadily waiting ties within about a month, and one with 1000 waiting within about five years.

## Choose an Exponential Key So Insertion Stays Precise

The room runs out because the distribution above the cursor changes as the cursor moves. It would never run out if the distribution above any cursor were the distribution above 0, shifted by $c$. With the survival function $S(x)=P(X>x)$, that asks

$$
P(X>c+x\mid X>c)=P(X>x)\quad\Longleftrightarrow\quad S(c+x)=S(c)\cdot S(x),
$$

whose only monotone solutions are $S(x)=e^{-\lambda x}$. **The key must be exponential**, the distribution known for this **memorylessness**. With $\lambda=1$, the fair draw is the cursor plus an ordinary draw, which inverting $S$ gives in closed form:

$$
X=c+\text{Exp}(1)=c-\ln(1-U),\qquad U\sim\text{Uniform}[0,1).
$$

The cursor now moves up by the mean of the smallest of $M$ exponentials, $1/M$, per card taken, so after $K$ cards it's near $K/M$ while waiting keys are about $1/M$ apart. Doubles there are about $K/M\cdot2^{-52}$ apart, so keys tie only once $K$ nears $2^{52}$.

![Distinct doubles in one unit of room above the cursor, on a log scale, against cards taken per waiting card. For a uniform key, the count falls in a straight line from 2^53 and drops below 20 waiting cards at K/M of about 34. For an exponential key, it stays near 10^15 across the whole range](images/random-new-card-order-precision.svg)

**This is the uniform scheme in another coordinate.** The map $x=-\ln(1-u)$ is increasing and carries a uniform $u$ to an $\text{Exp}(1)$ key, so the order and every probability above are unchanged, and only the numbers stored and computed differ. Both have to change: storing $g(u)$ for another increasing $g$ would still draw through $g^{-1}(c)$, which is near 1. The exponential's draw never refers to where the cursor sits on $(0,1)$.

## Place Imported Reviewed Cards at the Cursor

A card imported with review history is created no longer new, so the cursor reads its key without the card ever being taken from the order. It takes the cursor itself as its key. Drawing above the cursor would raise the cursor past cards still waiting, and every card created later would land behind them.

## References

- [Random new card order favors cards added after study has started](https://github.com/hi-ogawa/ytsub-v5/issues/798), the analysis, simulations, and alternatives, including Anki's daily reshuffle and how this approach fits deck groups
- [Memorylessness](https://en.wikipedia.org/wiki/Memorylessness) (Wikipedia), the property and why the exponential is the only continuous distribution with it
