# Random New Card Order

A deck with the random new card order shows its new cards in a shuffled order, and study takes cards from the front. The learner keeps creating cards while studying, as they bookmark more lines. This document explains where a created card should go so the order stays random, and why the [scheduler](../../src/server/lib/scheduling.ts) gives each card a key equal to the cursor plus an exponential.

## Order Cards by a Random Key

Say $D$ cards are done, which means study already took them from the front, and $W$ new cards remain, counting a card just created. The order stays random when the created card is equally likely to land at any of the $W$ places, so it lands at the front with probability

$$
P_\text{fair}(\text{front})=\frac{1}{W}.
$$

A simple way to shuffle is to give each card a random key when it is created, uniform on $(0,1)$, and sort the cards by key. Study takes the smallest keys first, so the boundary between done and remaining sits at about $D/(D+W)$. A created card lands below the boundary, at the front, with about that probability:

$$
P_\text{fixed}(\text{front})\approx\frac{D}{D+W}.
$$

Halfway through a deck with 50 new cards, that is 0.5 rather than 0.02. Late in a deck, the order acts like most recently created first.

![100 cards with keys uniform on 0 to 1. Halfway through, the 50 smallest keys are done, below a boundary with the 50 remaining cards. A key fixed at creation draws from the whole range, so about half the time it lands below the boundary, at the front](images/random-new-card-order-fixed.svg)

## Insert a Created Card Above the Cards Done

Call that boundary the **cursor** $c$, the largest key among the cards done. All that is known about a remaining card's key is that it is above $c$. So a created card is just like a remaining card when its key is drawn the same way, uniform on $(c,1)$, and it then lands at each of the $W$ places with probability $1/W$.

![The same 50 done and 50 remaining cards, with the boundary named the cursor c. A key drawn above the cursor lands only among the remaining cards, at any of the 51 ranks with probability 1/51 each](images/random-new-card-order-above-cursor.svg)

The scheduler reads the cursor from the cards, as the largest key among the deck's cards that are no longer new. Undoing a rating makes a card new again, so the cursor moves back with it.

This draw is fair, but the range it draws from, $(c,1)$, keeps shrinking toward 1. Each day, the learner studies $S$ of the $W$ remaining cards, which takes the $S$ smallest keys. The $S$-th smallest sits about $S/W$ of the range above the cursor, so each day keeps $1-S/W$ of the range, and the cards created that day draw their keys inside what is left. With about $W$ cards remaining each morning, however many are created and studied, every day keeps the same share, and after $T$ days the range is

$$
1-c\approx\left(1-\frac{S}{W}\right)^{T}.
$$

**The range runs out of bits.** Doubles near 1 are $2^{-53}$ apart, so the range starts with 53 bits of distinct keys and loses $-\log_2$ of the daily share each day. A learner who studies 20 of 100 remaining cards each day keeps about 0.8, a third of a bit, and runs out in about 165 days. One who studies 10 of 20 each day keeps half, one bit, and runs out in about 53 days. One who studies 20 of 1000 keeps about 0.98 and runs out in about five years. A simulation that keeps 20 cards remaining and studies one at a time saw its first tie after 632 cards.

## Choose an Exponential Key So Insertion Stays Fair and Precise

The figure shows the draw above the cursor at three points as study goes on. Each row shades the density of the draw and marks 8 evenly spaced quantiles under it, where 8 draws typically land.

![Two columns, uniform and exponential keys, each showing the draw above the cursor at three points as study goes on, as a shaded density with 8 quantiles under it. The uniform cursor moves to 0.63 and 0.86, and the box above it, which always ends at 1, gets narrower and taller. The exponential cursor moves to 1 and 2, and the same curve shifts right with it](images/random-new-card-order-shape.svg)

The uniform draw always ends at 1, so it gets narrower as the cursor moves and the range runs out. The exponential draw keeps its shape and shifts with the cursor. It loses the same share of what is left over every unit of distance, so the draw above $c$ is the draw above 0, shifted by $c$.

That shift is what fairness needs. A remaining card's key is still only known to be above $c$, and the keys are independent, so which card was taken, and where, tells it nothing more. The key then follows the density from 0, cut at $c$ and scaled back to area 1, and a created card is fair when it draws from that same shape. The next figure compares the two.

![Two columns, uniform and exponential keys. In the top row, each density from 0 is cut at the cursor c, with the part below c marked done. In the bottom row, the part left above c is scaled back to area 1 and overlaid with a dashed fresh draw at c, the original shape shifted to c. For the uniform, the scaled piece is a box on c to 1 twice as tall, while the fresh draw c + U is a unit-wide box that reaches past 1, so they do not match. For the exponential, the scaled piece and the fresh draw c + Exp(1) are the same curve](images/random-new-card-order-cut.svg)

They match only for the exponential. This property is called **memorylessness**. With $S(x)=P(X>x)$, it asks for

$$
S(c+x)=S(c)\,S(x),
$$

so the chance of passing $c+x$ is the chance of passing $c$, times a chance of going $x$ further that does not depend on $c$. The only monotone solutions are $S(x)=e^{-\lambda x}$, so only the exponential has it. The standard notation for this distribution is $\text{Exp}(\lambda)$, where $\lambda$ is the rate and $1/\lambda$ the mean. Take $\lambda=1$.

**Memorylessness keeps the remaining cards in a uniform shuffle.** With the exponential, the keys of the remaining cards, old or new, follow one distribution, so nothing tells them apart and every order of them is equally likely. A card created now lands at the front with probability exactly $1/W$. Shifting a uniform with the cursor, $c+U$, would never run out of range either, but the dashed box shows why it is unfair: a uniform cut at $c$ is narrower than the unit-wide box that $c+U$ draws from. The [fairness proof](random-new-card-order-fairness.md) works this out with survival functions.

**The cursor grows by about $1/W$ per card done.** By memorylessness, the key of each remaining card sits an $\text{Exp}(1)$ above the cursor, and the smallest of $W$ such gaps is $\text{Exp}(W)$, whose mean is $1/W$. With $W_k$ cards remaining when the $k$-th card is done,

$$
c\approx\sum_{k=1}^{D}\frac{1}{W_k}\le D.
$$

With $W$ steady, that is $D/W$. The worst case studies each card right after creating it, so $W=1$ every time and $c\approx D$. Doubles near $c$ are about $c\cdot2^{-52}$ apart, so the keys of two of the $W$ remaining cards share a double with probability about $W^2c\cdot2^{-53}\le W^2D\cdot2^{-53}$. That is about $10^{-4}$ with a million cards done and 1000 remaining. In bits, the exponential key loses one only each time the cursor doubles, while the uniform key loses bits every day.

## Draw the Key from a Uniform

A card created at cursor $c$ draws an $\text{Exp}(1)$ and adds $c$. A computer draws $U$ uniform on $[0,1)$, written $U\sim\text{Uniform}[0,1)$. Inverting the exponential's CDF, $U=1-e^{-x}$, turns it into the $\text{Exp}(1)$ draw $-\ln(1-U)$:

$$
X=c-\ln(1-U),\qquad U\sim\text{Uniform}[0,1).
$$

![The curve −ln(1 − U) for U from 0 to 1. It starts at 0, rises slowly through about 0.69 at U = 0.5, and climbs steeply as U approaches 1](images/random-new-card-order-inverse.svg)

The scheduler stores this key as the card's `position`.

**This is the uniform scheme in another coordinate.** The map $x=-\ln(1-u)$ is increasing, so applying it to every uniform key keeps the order and every probability above the same. Only the stored numbers differ. With $W$ steady, each card done keeps $1-1/W$ of the uniform range, so after $D$ cards the range $(1-1/W)^D\approx e^{-D/W}$ becomes the exponential cursor $D/W$.

![The curve x = −ln(1 − u), with uniform keys u on the horizontal axis and exponential keys x on the vertical axis. The cursor sits at u = 1 − e^(−D/W) and at x = D/W. Keys of remaining cards squeezed into the sliver just below u = 1 come out spread evenly above the cursor in x](images/random-new-card-order-map.svg)

## References

- [Memorylessness](https://en.wikipedia.org/wiki/Memorylessness) (Wikipedia), the property and why the exponential is the only continuous distribution with it
- [Inverse transform sampling](https://en.wikipedia.org/wiki/Inverse_transform_sampling) (Wikipedia), how inverting a distribution's CDF turns a uniform draw into a draw from that distribution
