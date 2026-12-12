# Random New Card Order

A deck with the random new card order introduces its new cards in a shuffled order, while new cards keep arriving as the learner bookmarks more lines. For the order to stay random, every card waiting should be equally likely to come next, whenever it was added. This document derives what that asks of each card's sort key, and why the [scheduler](../../src/server/lib/scheduling.ts) stores a position drawn as the cursor plus an exponential.

## Sweep a Cursor Through the Keys

Each card has a key drawn independently from one distribution, and the queue introduces the waiting card with the smallest key. This sweeps a **cursor** $c$ upward, the largest key among the cards already introduced. All the scheduler knows about a waiting key is that it lies above $c$, so the waiting keys are independent draws from the key's distribution conditioned on $X>c$.

**An added card is fair exactly when it draws from that same conditional distribution.** Its key and the $M$ waiting keys are then $M+1$ independent draws from one distribution, every order of them is equally likely, and

$$
P(\text{added card comes next})=\frac{1}{M+1}.
$$

## See Why Random Ids Favor Added Cards

The order used to sort by card id, a random UUID, which acts as a key uniform on $(0,1)$, with the cursor near the share $t$ of the original cards already introduced. An added card draws from all of $(0,1)$. Below the cursor it has the smallest key left, and above it it lands at a uniform place among the waiting cards:

$$
P(\text{added card comes next})=t+(1-t)\cdot\frac{1}{M+1}.
$$

**The bias grows as the deck matures.** Halfway through a deck with 50 cards waiting, an added card comes next with probability 0.51 rather than 0.02, so late in a deck the order acts like newest first.

## Draw Above the Cursor

Drawing the added key from $(c,1)$ gives it the waiting cards' distribution. Each card stores its key, and the cursor is the largest stored key among the deck's cards that are no longer new, so undoing a rating moves the cursor back with the card.

## Run Out of Room Near 1

The smallest of $M$ keys uniform on $(c,1)$ sits on average $(1-c)/(M+1)$ above the cursor, so each introduction shrinks the room above it by that fraction. After $K$ introductions with a steady backlog of $M$,

$$
1-c\approx\left(1-\frac{1}{M+1}\right)^K\approx e^{-K/M}.
$$

**The room shrinks toward 1, where doubles are a fixed $2^{-53}$ apart.** It holds about $2^{53}e^{-K/M}$ distinct keys, fewer than the $M$ cards that need them once $K/M\gt53\ln2-\ln M$, which is about 34 for a backlog of 20. A simulation saw its first tie after 632 introductions. At 20 new cards a day, a steady backlog of 20 ties within about a month, and a backlog of 1000 within about five years.

## Keep the Room's Shape at Every Cursor

The room runs out because the distribution above the cursor changes as the cursor moves. It would last forever if the distribution above any cursor were the distribution above 0, shifted by $c$. With the survival function $S(x)=P(X>x)$, that asks

$$
P(X>c+x\mid X>c)=P(X>x)\quad\Longleftrightarrow\quad S(c+x)=S(c)\cdot S(x),
$$

whose only monotone solutions are $S(x)=e^{-\lambda x}$. **The key must be exponential**, the distribution known for this **memorylessness**. With $\lambda=1$, drawing above the cursor is the cursor plus an ordinary draw, which inverting $S$ gives in closed form:

$$
X=c+\text{Exp}(1)=c-\ln(1-U),\qquad U\sim\text{Uniform}[0,1).
$$

The draw never refers to where the cursor sits on $(0,1)$, which is what keeps precision. Storing $g(u)$ for some other increasing $g$ would still draw through $g^{-1}(c)$, which is near 1.

## Read It as the Same Order in Another Coordinate

The map $x=-\ln(1-u)$ is increasing and carries a uniform $u$ to an $\text{Exp}(1)$ key, so it gives the same order and the same probabilities, and only the numbers stored change. The cursor now moves up by the mean of the smallest of $M$ exponentials, $1/M$, per introduction, so after $K$ introductions it's near $K/M$ while waiting keys are about $1/M$ apart. Doubles there are about $K/M\cdot2^{-52}$ apart, so keys tie only once $K$ nears $2^{52}$.

![Distinct doubles in one unit of room above the cursor, on a log scale, against introductions per card waiting. For a uniform key, the count falls in a straight line from 2^53 and drops below a backlog of 20 at K/M of about 34. For an exponential key, it stays near 10^15 across the whole range](images/random-new-card-order-precision.svg)

A card imported with review history isn't new, so it takes the cursor itself as its position. Drawing above the cursor would raise the cursor past cards still waiting, and every card added later would land behind them.

## References

- [Random new card order favors cards added after study has started](https://github.com/hi-ogawa/ytsub-v5/issues/798), the analysis, simulations, and alternatives, including Anki's daily reshuffle and how this approach fits deck groups
- [Memorylessness](https://en.wikipedia.org/wiki/Memorylessness) (Wikipedia), the property and why the exponential is the only continuous distribution with it
