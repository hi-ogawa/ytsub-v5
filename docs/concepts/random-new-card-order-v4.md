# Random New Card Order

A deck with the random new card order shows its new cards in a shuffled order, and study takes cards from the front. The learner keeps creating cards while studying, as they bookmark more lines. This document explains where a created card should go so the order stays random, and why the [scheduler](../../src/server/lib/scheduling.ts) gives each card a key equal to the cursor plus an exponential.

## Order Cards by a Random Key

Say $D$ cards are done, which means study already took them from the front, and $W$ new cards are waiting, counting a card just created. The order stays random when the created card is equally likely to land at any of the $W$ places, so it lands at the front with probability

$$
P_\text{fair}(\text{front})=\frac{1}{W}.
$$

A simple way to shuffle is to give each card a random key when it is created, uniform on $(0,1)$, and sort the cards by key. Study takes the smallest keys first, so the boundary between done and waiting sits at about $D/(D+W)$. A created card lands below the boundary, at the front, with about that probability:

$$
P_\text{fixed}(\text{front})\approx\frac{D}{D+W}.
$$

Halfway through a deck with 50 new cards, that is 0.5 rather than 0.02. Late in a deck, the order acts like most recently created first.

![100 cards with keys uniform on 0 to 1. Halfway through, the 50 smallest keys are done, below a boundary with the 50 waiting cards. A key fixed at creation draws from the whole range, so about half the time it lands below the boundary, at the front](images/random-new-card-order-fixed.svg)

## Insert a Created Card Above the Cards Done

Call that boundary the **cursor** $c$, the largest key among the cards done. All that is known about a waiting key is that it is above $c$. So a created card is just like a waiting card when its key is drawn the same way, uniform on $(c,1)$, and it then lands at each of the $W$ places with probability $1/W$.

![The same 50 done and 50 waiting cards, with the boundary named the cursor c. A key drawn above the cursor lands only among the waiting cards, at any of the 51 ranks with probability 1/51 each](images/random-new-card-order-above-cursor.svg)

The scheduler reads the cursor from the cards, as the largest key among the deck's cards that are no longer new. Undoing a rating makes a card new again, so the cursor moves back with it.

This draw is fair, but the range it draws from, $(c,1)$, keeps shrinking toward 1. Each day, the learner studies $S$ of the $W$ cards waiting, which takes the $S$ smallest keys. The $S$-th smallest sits about $S/(W+1)$ of the range above the cursor, so each day keeps $1-S/(W+1)$ of the range, and the cards created that day draw their keys inside what is left. With about $W$ cards waiting each morning, however many are created and studied, every day keeps the same share, and after $T$ days the range is

$$
1-c\approx\left(1-\frac{S}{W+1}\right)^{T}.
$$

The $+1$ matters only when a day studies most of the pile, and otherwise the share is about $1-S/W$.

**The range runs out of bits.** Doubles near 1 are $2^{-53}$ apart, so the range starts with 53 bits of distinct keys and loses $-\log_2$ of the daily share each day. A learner who studies 20 of 100 cards waiting each day keeps about 0.8, a third of a bit, and runs out in about 165 days. One who studies all 20 of 20 each day keeps $1/21$, over 4 bits, and runs out in about 12 days. One who studies 20 of 1000 keeps about 0.98 and runs out in about five years. A simulation that keeps 20 cards waiting and studies one at a time saw its first tie after 632 cards.

## Choose an Exponential Key So Insertion Stays Fair and Precise

The range runs out because uniform keys live in a bounded interval, and each day of study takes a share of what is left. The obvious fix drops the bound and draws $c+U$, a uniform one unit wide placed at the cursor. Its range never shrinks, but it is not fair. The waiting keys were drawn above older, lower cursors, so they sit less than a unit above $c$, and a key spread over a full unit lands behind them more often than its share. Take a fresh deck with two cards, and take the front at key $c$. The card left is uniform on $(c,1)$, and a card created now draws $c+U$, so it lands ahead with probability $(1-c)/2$ rather than $1/2$.

So the key has to do two things at once. For fairness, a created card draws from the waiting keys' own distribution above $c$. For precision, that draw keeps its spread as the cursor moves. Both hold when the key's distribution above any cursor is its distribution above 0, shifted by $c$.

The figure shows the draw above the cursor after 0, 1 and 2 cards done per waiting card. Each row shades the density of the draw and marks 8 evenly spaced quantiles under it, where 8 draws typically land.

![Two columns, uniform and exponential keys, each showing the draw above the cursor after 0, 1 and 2 cards done per waiting card, as a shaded density with 8 quantiles under it. The uniform cursor moves to 0.63 and 0.86, and the box above it, which always ends at 1, gets narrower and taller. The exponential cursor moves to 1 and 2, and the same curve shifts right with it](images/random-new-card-order-shape.svg)

The uniform draw always ends at 1, so it gets narrower as the cursor moves and the range runs out. The exponential draw keeps its shape and shifts with the cursor. It loses the same share of what is left over every unit of distance, like a substance with a half-life, so the draw above $c$ is the draw above 0, shifted by $c$. The next figure checks this. It cuts each density at the cursor, scales what is left back to area 1, and sets a fresh draw at $c$ beside it.

![Two rows, uniform and exponential. On the left, each density from 0 is cut at the cursor c, with the part below c marked done. On the right, the part left above c is scaled back to area 1 and overlaid with a dashed fresh draw at c, the original shape shifted to c. For the uniform, the scaled piece is a box on c to 1 twice as tall, while the fresh draw c + U is a unit-wide box that reaches past 1, so they do not match. For the exponential, the scaled piece and the fresh draw c + Exp(1) are the same curve](images/random-new-card-order-cut.svg)

This property is called **memorylessness**. With $S(x)=P(X>x)$, it asks for

$$
S(c+x)=S(c)\,S(x),
$$

so the chance of passing $c+x$ is the chance of passing $c$, times a chance of going $x$ further that does not depend on $c$. The only monotone solutions are $S(x)=e^{-\lambda x}$, so only the exponential has it. The standard notation for this distribution is $\text{Exp}(\lambda)$, where $\lambda$ is the rate and $1/\lambda$ the mean. Take $\lambda=1$.

**Memorylessness keeps the waiting cards in a uniform shuffle.** A waiting key is only known to be above $c$, and the keys are independent, so which card was taken, and where, tells a waiting key nothing more. Each waiting key then follows what is left above $c$, scaled back to area 1, as on the right of the figure above. For the exponential, that is the original shape shifted to $c$, which is exactly how a card created now draws its key. So every waiting key, old or new, follows one distribution, nothing tells them apart, and every order of them is equally likely. A card created now lands at the front with probability exactly $1/W$. The dashed box shows why $c+U$ is unfair, because a uniform cut at $c$ is narrower than the unit-wide box that $c+U$ draws from. The [fairness proof](random-new-card-order-fairness.md) works this out with survival functions.

**The cursor grows by about $1/W$ per card done.** The smallest of $W$ independent $\text{Exp}(1)$ draws is $\text{Exp}(W)$, whose mean is $1/W$. With $W_k$ cards waiting when the $k$-th card is done,

$$
c\approx\sum_{k=1}^{D}\frac{1}{W_k}\le D.
$$

With $W$ steady, that is $D/W$. The worst case studies each card right after creating it, so $W=1$ every time and $c\approx D$. Doubles near $c$ are about $c\cdot2^{-52}$ apart, so two of the $W$ waiting keys share a double with probability about $W^2c\cdot2^{-53}\le W^2D\cdot2^{-53}$. That is about $10^{-4}$ with a million cards done and 1000 waiting. In bits, the exponential key loses one only each time the cursor doubles, while the uniform key loses bits every day.

![Distinct doubles in one unit of range above the cursor, on a log scale, against cards done per waiting card. For a uniform key, the count falls in a straight line from 2^53 and drops below 20 waiting cards at D/W of about 34. For an exponential key, it stays near 10^15 across the whole range](images/random-new-card-order-precision.svg)

## Draw the Key from a Uniform

A card created at cursor $c$ draws an $\text{Exp}(1)$ and adds $c$. A computer draws $U$ uniform on $[0,1)$, written $U\sim\text{Uniform}[0,1)$. Inverting the exponential's CDF, $U=1-e^{-x}$, turns it into the $\text{Exp}(1)$ draw $-\ln(1-U)$:

$$
X=c-\ln(1-U),\qquad U\sim\text{Uniform}[0,1).
$$

The scheduler stores this key as the card's `position`.

**This is the uniform scheme in another coordinate.** The map $x=-\ln(1-u)$ is increasing, so applying it to every uniform key keeps the order and every probability above the same. Only the stored numbers differ. The uniform range $e^{-D/W}$ becomes the exponential cursor $D/W$.

![The curve x = −ln(1 − u), with uniform keys u on the horizontal axis and exponential keys x on the vertical axis. The cursor sits at u = 1 − e^(−D/W) and at x = D/W. Waiting keys squeezed into the sliver just below u = 1 come out spread evenly above the cursor in x](images/random-new-card-order-map.svg)

## Place Imported Reviewed Cards at the Cursor

A card imported with review history is not new, so the cursor counts its key, even though study never took it from the front. So the card takes the cursor itself as its key. A key above the cursor would raise the cursor past cards still waiting, and every card created later would land behind them.

## References

- [Random new card order favors cards added after study has started](https://github.com/hi-ogawa/ytsub-v5/issues/798), the analysis, simulations, and alternatives, including Anki's daily reshuffle and how this approach fits deck groups
- [Memorylessness](https://en.wikipedia.org/wiki/Memorylessness) (Wikipedia), the property and why the exponential is the only continuous distribution with it
- [Inverse transform sampling](https://en.wikipedia.org/wiki/Inverse_transform_sampling) (Wikipedia), how inverting a distribution's CDF turns a uniform draw into a draw from that distribution
