# Random New Card Order: Fairness Proof

TODO: review

This appendix to [Random New Card Order](random-new-card-order.md) proves that a card created during study lands at a uniform place among the remaining cards when its key is the cursor plus an $\text{Exp}(1)$ draw. The whole proof comes down to one ratio, $S(m+x)/S(m)$, and whether it equals $S(x)$.

## State the Claim

Each card's key is drawn independently, with survival function $S(x)=P(X>x)$, and study takes the card with the smallest key. The cursor is the key of the card taken last. The claim is about what the keys of the remaining cards look like after a card is taken:

> Given the card taken and its key $m$, the keys of the remaining cards, measured from $m$, are independent, each with survival function $S$, exactly like a fresh batch drawn at the cursor.

A fresh batch drawn at the cursor is $m+E_j$ with each $E_j$ drawn from $S$, so $P(m+E_j>m+x_j)=S(x_j)$. Two random vectors have the same distribution when their joint survival functions agree everywhere, so the claim is

$$
P\bigl(X_2>m+x_2,\ \dots,\ X_n>m+x_n \;\big|\; X_1=m \text{ is the smallest}\bigr)=\prod_{j\ge2}S(x_j)
$$

for every $x_2,\dots,x_n\ge0$, taking the card taken to be $X_1$.

## Condition on the Card Taken

The card taken has the smallest key, so "$X_1=m$ is the smallest" means $X_1=m$ and every other $X_j>m$. The other keys are independent of $X_1$ and of each other, so the condition tells each of them only that it lies above $m$:

$$
P\bigl(X_2>m+x_2,\ \dots \;\big|\; X_1=m \text{ is the smallest}\bigr)=\prod_{j\ge2}P(X_j>m+x_j\mid X_j>m)=\prod_{j\ge2}\frac{S(m+x_j)}{S(m)}.
$$

The product holds for any distribution, so the keys stay independent whatever their distribution. What remains is whether each factor equals $S(x_j)$.

## Test the Ratio

Each factor equals $S(x)$ for every cursor $m$ exactly when

$$
\frac{S(m+x)}{S(m)}=S(x)\quad\Longleftrightarrow\quad S(m+x)=S(m)\,S(x).
$$

This is memorylessness. Its only monotone solutions are $S(x)=e^{-\lambda x}$, and with $\lambda=1$ the keys of the remaining cards, measured from the cursor, are independent $\text{Exp}(1)$ draws. A card created now draws the cursor plus an $\text{Exp}(1)$, so its key has the same distribution as the key of every remaining card.

## Check the Uniform Keys

Keys uniform on $(0,1)$ have $S(u)=1-u$, so the factor is

$$
\frac{S(m+x)}{S(m)}=\frac{1-m-x}{1-m},
$$

the survival function of a key uniform on $(m,1)$. This settles both uniform schemes.

- **A key drawn uniform on $(c,1)$** matches the keys of the remaining cards, so it is fair. Their range $1-m$ shrinks with every card taken, which is the range running out.
- **A key drawn as $c+U$** has survival $1-x$, which differs from the factor of the remaining cards' keys whenever $m>0$, so it is not fair. It spreads over a full unit while the remaining cards' keys spread over $1-m$, so it lands behind them more often than its share.

## Add Cards and Repeat

After a card is taken, the keys of the remaining cards are the cursor plus independent $\text{Exp}(1)$ draws. Cards created at that cursor draw the same, independently, so old and new keys together are still independent draws from one distribution. The next card taken starts the same computation over with a new $m$, so this holds after every card taken and every card created.

Independent draws from one continuous distribution have no reason to prefer one order over another, so all $W!$ orders of the $W$ remaining cards are equally likely. A card is at the front with probability $1/W$, whether it waited since the deck was created or was created a moment ago.
