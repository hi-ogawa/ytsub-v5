# Random New Card Order

A deck with the random new card order shows its new cards in a shuffled order, and study takes cards from the front. The learner keeps creating cards while studying, as they bookmark more lines. This document models the order as a race of alarm clocks, and derives from it the key the [scheduler](../../src/server/lib/scheduling.ts) gives each card, $c-\ln(1-U)$.

## Model the Order as a Race of Clocks

Give each new card an alarm clock. Study takes the card whose alarm rings first, then the next, and so on. A card's **key** is the time its alarm rings, and the scheduler stores it as the card's `position`. The **cursor** $c$ is the current time, which is when the last alarm rang, the largest key among the cards no longer new.

Say $D$ cards are done, and $W$ new cards are waiting, counting a card just created. The order is fair when it doesn't matter when a card joined the race. A card created now is then equally likely to be at any of the $W$ places, so

$$
P_\text{fair}(\text{front})=\frac{1}{W}.
$$

## Use Clocks That Don't Age

A clock ages when it gets closer to ringing the longer it waits. If clocks aged, a card that joined early would have an edge over one created now, and the race would favor one or the other. So a fair race needs clocks that don't age. A clock that hasn't rung by time $c$ must look, from $c$ on, like a fresh clock started at $c$. The figure checks this. It cuts the density of a clock's ring time at $c$, scales what is left back to area 1, and sets a fresh clock started at $c$ beside it.

![Two rows, uniform and exponential. On the left, each density from 0 is cut at the cursor c, with the part below c marked done. On the right, the part left above c is scaled back to area 1 and overlaid with a dashed fresh draw at c, the original shape shifted to c. For the uniform, the scaled piece is a box on c to 1 twice as tall, while the fresh draw c + U is a unit-wide box that reaches past 1, so they do not match. For the exponential, the scaled piece and the fresh draw c + Exp(1) are the same curve](images/random-new-card-order-cut.svg)

In terms of $S(x)=P(X>x)$, the chance that a clock hasn't rung by time $x$, looking fresh from $c$ on reads

$$
S(c+x)=S(c)\,S(x).
$$

The chance of lasting past $c+x$ is the chance of lasting past $c$, times a chance of lasting $x$ more that doesn't depend on $c$. This is **memorylessness**, and its only monotone solutions are $S(x)=e^{-\lambda x}$, so the clocks must be exponential, like unstable atoms that decay at a constant rate. The standard notation for this distribution is $\text{Exp}(\lambda)$, where $\lambda$ is the rate and $1/\lambda$ the mean. Take $\lambda=1$.

**Memorylessness keeps the waiting cards in a uniform shuffle.** A waiting clock is only known not to have rung by $c$, and the clocks are independent, so which card was taken, and when, tells a waiting clock nothing more. Each waiting clock then follows what is left above $c$, scaled back to area 1, as on the right of the figure above. For an exponential clock, that is the original shape shifted to $c$, which is exactly a clock started now. So every waiting clock, old or new, follows one distribution, nothing tells them apart, and every order of them is equally likely. A card created now is at the front with probability exactly $1/W$. The [fairness proof](random-new-card-order-fairness.md) works this out with survival functions.

## Time Advances by About $1/W$ per Card Done

The figure compares the ring time of a clock above the current time, for a clock that must ring by time 1 and for an exponential clock. The first is squeezed against 1 as time passes. The second keeps its shape and moves with the cursor.

![Two columns, uniform and exponential keys, each showing the draw above the cursor after 0, 1 and 2 cards done per waiting card, as a shaded density with 8 quantiles under it. The uniform cursor moves to 0.63 and 0.86, and the box above it, which always ends at 1, gets narrower and taller. The exponential cursor moves to 1 and 2, and the same curve shifts right with it](images/random-new-card-order-shape.svg)

With $W$ exponential clocks running, the first ring comes after $\text{Exp}(W)$, whose mean is $1/W$. With $W_k$ cards waiting when the $k$-th card is done, the current time is

$$
c\approx\sum_{k=1}^{D}\frac{1}{W_k}\le D.
$$

With $W$ steady, that is $D/W$. The worst case studies each card right after creating it, so $W=1$ every time and $c\approx D$. Doubles near $c$ are about $c\cdot2^{-52}$ apart, so two of the $W$ waiting keys share a double with probability about $W^2c\cdot2^{-53}\le W^2D\cdot2^{-53}$. That is about $10^{-4}$ with a million cards done and 1000 waiting.

![Distinct doubles in one unit of room above the cursor, on a log scale, against cards done per waiting card. For a uniform key, the count falls in a straight line from 2^53 and drops below 20 waiting cards at D/W of about 34. For an exponential key, it stays near 10^15 across the whole range](images/random-new-card-order-precision.svg)

## Draw the Key from a Uniform

A clock started at time $c$ rings at $c$ plus an $\text{Exp}(1)$ wait. A computer draws $U$ uniform on $[0,1)$, written $U\sim\text{Uniform}[0,1)$. Inverting the exponential's CDF, $U=1-e^{-x}$, turns it into the $\text{Exp}(1)$ draw $-\ln(1-U)$. So a card created at time $c$ gets the key

$$
X=c+\text{Exp}(1)=c-\ln(1-U),\qquad U\sim\text{Uniform}[0,1).
$$

## Compare Clocks That Age

**A key drawn uniform on $(0,1)$ at creation** is a clock started at time 0, whenever the card arrives. A card created at time $c$ has then already rung with probability $c$, and it goes straight to the front. Study takes the smallest keys first, so $c$ is about the share done, and

$$
P_\text{fixed}(\text{front})\approx\frac{D}{D+W}.
$$

Halfway through a deck with 50 new cards, that is 0.5 rather than 0.02. Late in a deck, the order acts like most recently created first.

![100 cards with keys uniform on 0 to 1. Halfway through, the 50 smallest keys are done, below a boundary with the 50 waiting cards. A key fixed at creation draws from the whole range, so about half the time it lands below the boundary, at the front](images/random-new-card-order-fixed.svg)

**A key drawn uniform on $(c,1)$** starts the clock at $c$, so it is fair, but the clock must ring by time 1, and it ages. Its rate of ringing at time $t$ is $1/(1-t)$, which grows without bound, so the rings crowd toward 1. The waiting rings are spread evenly over the time left, so the first of $W$ of them comes about $1/W$ of it after the cursor, and each card done keeps $1-1/W$ of the time left. With $W_k$ cards waiting when the $k$-th card is done, $1-c\approx\prod_k(1-1/W_k)$. Take a learner who starts with $W_0$ cards waiting, then creates $A$ cards a day and studies $S$ a day, so that after $T$ days $W_T=W_0+(A-S)T$ are waiting. A pile that grows or drains changes by the same amount with each card done, and the product comes to about $(W_T/W_0)^{S/(S-A)}$. A growing pile loses time only as a power of its growth, a deck with no new cards keeps exactly the share still waiting, and a draining pile with some new cards empties and then keeps pace with what is created. That leaves the steady pile, $A=S=N$, where every card done keeps the same share, so $1-c\approx(1-1/W)^{NT}$, which shrinks geometrically. Doubles near 1 are $2^{-53}$ apart, so the time left starts with about $2^{53}$ distinct keys, and keys start to tie once fewer than $W$ are left. With 20 cards waiting, $(19/20)^n\cdot2^{53}$ drops below 20 at about $n=660$ cards done, 33 days at 20 a day, and a simulation of that deck saw its first tie after 632. With 1000 waiting, the drop below 1000 comes at about 30,000 cards done, four years at 20 a day.

This clock is the exponential clock read on a squashed dial. The map $x=-\ln(1-u)$ turns its time $u$ into exponential time $x$, and it is increasing, so the race and every probability stay the same. Only the stored numbers differ, and the time left $e^{-D/W}$ becomes the exponential time $D/W$.

![The curve x = −ln(1 − u), with uniform keys u on the horizontal axis and exponential keys x on the vertical axis. The cursor sits at u = 1 − e^(−D/W) and at x = D/W. Waiting keys squeezed into the sliver just below u = 1 come out spread evenly above the cursor in x](images/random-new-card-order-map.svg)

**A key drawn as $c+U$** gives a fresh clock that never runs out of time, but it ages, and it joins clocks that have already aged. Take a fresh deck with two cards, and take the front at time $c$. The card left rings uniformly on $(c,1)$, and a card created now with key $c+U$ rings first with probability $(1-c)/2$ rather than $1/2$.

## Place Imported Reviewed Cards at the Cursor

A card imported with review history is not new, so its alarm has already rung. It takes the current time $c$ as its key. A later key would move the current time past cards still waiting, and every card created after it would land behind them.

## References

- [Random new card order favors cards added after study has started](https://github.com/hi-ogawa/ytsub-v5/issues/798), the analysis, simulations, and alternatives, including Anki's daily reshuffle and how this approach fits deck groups
- [Memorylessness](https://en.wikipedia.org/wiki/Memorylessness) (Wikipedia), the property and why the exponential is the only continuous distribution with it
- [Inverse transform sampling](https://en.wikipedia.org/wiki/Inverse_transform_sampling) (Wikipedia), how inverting a distribution's CDF turns a uniform draw into a draw from that distribution
- [Poisson point process](https://en.wikipedia.org/wiki/Poisson_point_process) (Wikipedia), the race of memoryless clocks, where the next ring among $W$ clocks comes after $\text{Exp}(W)$
