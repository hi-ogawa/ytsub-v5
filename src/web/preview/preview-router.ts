import { type InferRouterInputs, os } from "@orpc/server";
import { type Grade, Rating, State } from "ts-fsrs";
import z from "zod";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import type { PreviewableRouter } from "../../lib/rpc-client.ts";
import {
  type DeckEdit,
  type DeckOptions,
  getCountKey,
  type ReviewCard,
  type ReviewQueueState,
  type RatingIntervals,
  type ReviewCounts,
} from "../../lib/scheduling.ts";

type FixtureCard = Omit<ReviewCard, "intervals"> & { step: number };

type FixtureDeck = DeckEdit & { queue: FixtureCard[] };

/** The server's defaults for a new deck */
const DEFAULT_OPTIONS: DeckOptions = {
  newPerDay: 20,
  reviewsPerDay: 200,
  learningSteps: ["1m", "10m"],
  relearningSteps: ["10m"],
  desiredRetention: 0.9,
};

type Inputs = InferRouterInputs<PreviewableRouter>;

/** A schema that passes the input through, typed as the server route's input */
function input<T>() {
  return z.custom<T>();
}

/**
 * An in-memory router with the server's deck and card routes over the fixture
 * sessions, for the preview. Besides the default deck, which rotates through the fixture
 * bookmarks, a finished deck, a deck whose card is on a video that isn't on
 * this device, and a deck whose card's bookmark was deleted show those states
 * without reviewing to them. It rotates cards rather than scheduling them: a
 * card still in its learning steps comes back three cards later, standing in
 * for the server's learn-ahead. Deck options are kept but
 * don't change the queue.
 */
export async function createPreviewRouter(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
  serverOnlyYoutubeId: string;
}) {
  const decks: FixtureDeck[] = [
    {
      id: "default",
      name: "Default",
      options: DEFAULT_OPTIONS,
      queue: await createFixtureQueue(options),
    },
    {
      id: "finished",
      name: "Finished",
      options: DEFAULT_OPTIONS,
      queue: [],
    },
    {
      id: "not-on-device",
      name: "Not on this device",
      options: DEFAULT_OPTIONS,
      queue: [
        {
          id: "card-not-on-device",
          bookmarkId: "bookmark-not-on-device",
          youtubeId: options.serverOnlyYoutubeId,
          state: State.Review,
          step: 0,
        },
      ],
    },
    {
      id: "deleted-bookmark",
      name: "Deleted bookmark",
      options: DEFAULT_OPTIONS,
      queue: [
        {
          id: "card-deleted-bookmark",
          bookmarkId: "bookmark-deleted",
          youtubeId: null,
          state: State.Review,
          step: 0,
        },
      ],
    },
  ];

  function findDeck(deckId: string) {
    const deck = decks.find((entry) => entry.id === deckId);
    if (!deck) {
      throw new Error(`Unknown deck: ${deckId}`);
    }
    return deck;
  }

  function getQueueState(queue: FixtureCard[]): ReviewQueueState {
    const counts: ReviewCounts = { new: 0, learning: 0, review: 0 };
    for (const card of queue) {
      counts[getCountKey(card.state)]++;
    }
    const card = queue[0];
    return {
      card: card && { ...card, intervals: getIntervals(card) },
      counts,
    };
  }

  // The card as it was before the review
  let lastReview: { card: FixtureCard; queue: FixtureCard[] } | undefined;

  return os.router({
    auth: {
      logout: os.handler(async () => ({ ok: true })),
    },
    decks: {
      listDecks: os
        .input(input<Inputs["decks"]["listDecks"]>())
        .handler(async () => ({
          items: decks.map(({ id, name, queue }) => ({
            id,
            name,
            counts: getQueueState(queue).counts,
          })),
        })),
      createDeck: os
        .input(input<Inputs["decks"]["createDeck"]>())
        .handler(async ({ input: { name } }) => {
          await delay();
          const id: string = crypto.randomUUID();
          decks.push({ id, name, options: DEFAULT_OPTIONS, queue: [] });
          return { id, name };
        }),
      getDeck: os
        .input(input<Inputs["decks"]["getDeck"]>())
        .handler(async ({ input: { id } }) => {
          const { name, options, queue } = findDeck(id);
          return { id, name, options, counts: getQueueState(queue).counts };
        }),
      updateDeck: os
        .input(input<Inputs["decks"]["updateDeck"]>())
        .handler(async ({ input: { id, name, options } }) => {
          await delay();
          const deck = findDeck(id);
          deck.name = name ?? deck.name;
          deck.options = { ...deck.options, ...options };
          return { id, name: deck.name };
        }),
      deleteDeck: os
        .input(input<Inputs["decks"]["deleteDeck"]>())
        .handler(async ({ input: { id } }) => {
          await delay();
          decks.splice(decks.indexOf(findDeck(id)), 1);
          return { id };
        }),
    },
    cards: {
      getQueue: os
        .input(input<Inputs["cards"]["getQueue"]>())
        .handler(async ({ input: { deckId } }) => {
          await delay();
          return getQueueState(findDeck(deckId).queue);
        }),
      reviewCard: os
        .input(input<Inputs["cards"]["reviewCard"]>())
        .handler(async ({ input: { id, rating } }) => {
          await delay();
          const queue = decks.find((deck) =>
            deck.queue.some((card) => card.id === id),
          )!.queue;
          const index = queue.findIndex((card) => card.id === id);
          const [card] = queue.splice(index, 1);
          lastReview = { card, queue };
          const next = getNextCard(card, rating as Grade);
          if (next) {
            queue.splice(Math.min(3, queue.length), 0, next);
          }
          return getQueueState(queue);
        }),
      undoReview: os
        .input(input<Inputs["cards"]["undoReview"]>())
        .handler(async ({ input: { id } }) => {
          await delay();
          const { card, queue } = lastReview!;
          const index = queue.findIndex((entry) => entry.id === id);
          if (index >= 0) {
            queue.splice(index, 1);
          }
          queue.unshift(card);
          return getQueueState(queue);
        }),
    },
  });
}

/** The first bookmarks of each fixture video, in a mix of states */
async function createFixtureQueue(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
}): Promise<FixtureCard[]> {
  const states = [State.Review, State.New, State.Learning, State.New];
  const queue: FixtureCard[] = [];
  for (const youtubeId of options.youtubeIds) {
    const session = await options.storage.getSession(youtubeId);
    for (const bookmark of session?.bookmarks.slice(0, 2) ?? []) {
      queue.push({
        id: `card-${queue.length}`,
        bookmarkId: bookmark.id,
        youtubeId,
        state: states[queue.length % states.length],
        step: 0,
      });
    }
  }
  return queue;
}

/**
 * The card as it comes back this session, or undefined once it leaves today's
 * queue, following learning steps of 1 and 10 minutes and one relearning step.
 */
function getNextCard(
  card: FixtureCard,
  rating: Grade,
): FixtureCard | undefined {
  if (rating === Rating.Easy) {
    return undefined;
  }
  switch (card.state) {
    case State.New: {
      return {
        ...card,
        state: State.Learning,
        step: rating === Rating.Good ? 1 : 0,
      };
    }
    case State.Learning: {
      if (rating === Rating.Good && card.step === 1) {
        return undefined;
      }
      return {
        ...card,
        step:
          rating === Rating.Again ? 0 : rating === Rating.Good ? 1 : card.step,
      };
    }
    case State.Relearning: {
      return rating === Rating.Good ? undefined : card;
    }
    case State.Review: {
      return rating === Rating.Again
        ? { ...card, state: State.Relearning, step: 0 }
        : undefined;
    }
  }
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Typical intervals for the steps `getNextCard` follows */
function getIntervals(card: FixtureCard): RatingIntervals {
  switch (card.state) {
    case State.New:
    case State.Learning: {
      return {
        [Rating.Again]: MINUTE_MS,
        [Rating.Hard]: (card.step === 0 ? 5.5 : 10) * MINUTE_MS,
        [Rating.Good]: card.step === 0 ? 10 * MINUTE_MS : 2 * DAY_MS,
        [Rating.Easy]: 8 * DAY_MS,
      };
    }
    case State.Relearning: {
      return {
        [Rating.Again]: 10 * MINUTE_MS,
        [Rating.Hard]: 15 * MINUTE_MS,
        [Rating.Good]: DAY_MS,
        [Rating.Easy]: 3 * DAY_MS,
      };
    }
    case State.Review: {
      return {
        [Rating.Again]: 10 * MINUTE_MS,
        [Rating.Hard]: 12 * DAY_MS,
        [Rating.Good]: 45 * DAY_MS,
        [Rating.Easy]: 400 * DAY_MS,
      };
    }
  }
}

/** Keeps the pending state visible, as a server round trip would */
function delay() {
  return new Promise((resolve) => setTimeout(resolve, 150));
}
