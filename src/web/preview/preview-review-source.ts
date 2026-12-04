import { type Grade, Rating } from "ts-fsrs";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import {
  type CardSchedule,
  createScheduler,
  LEARN_AHEAD_MS,
  previewIntervals,
  replayReviews,
  type SchedulerDeck,
  scheduleReview,
} from "../../lib/scheduler.ts";
import {
  type DeckEdit,
  type DeckOptions,
  type DeckSource,
  getCountKey,
  getTodayRange,
  type QueueCard,
  type QueueResponse,
  type ReviewCounts,
  type ReviewSource,
} from "../../lib/scheduling.ts";

type FixtureCard = Omit<QueueCard, "intervals"> & CardSchedule;

type FixtureDeck = DeckEdit & { queue: FixtureCard[] };

/** The server's defaults for a new deck */
const DEFAULT_OPTIONS: DeckOptions = {
  newPerDay: 20,
  reviewsPerDay: 200,
  learningSteps: ["1m", "10m"],
  relearningSteps: ["10m"],
  desiredRetention: 0.9,
};

/**
 * A fake of the server's deck and card routes over the fixture sessions, for
 * the preview. Besides the default deck, which rotates through the fixture
 * bookmarks, a finished deck, a deck whose card is on a video that isn't on
 * this device, and a deck whose card's bookmark was deleted show those states
 * without reviewing to them. Ratings schedule cards as on the server, with the
 * deck's steps and retention, but the queue is a simple rotation: a card due
 * within the learn-ahead limit comes back three cards later, and any other card
 * leaves the queue. The daily limits are kept but don't change the queue.
 */
export async function createPreviewReviewSource(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
  serverOnlyYoutubeId: string;
}): Promise<DeckSource & ReviewSource> {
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
          ...createFixtureSchedule("review"),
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
          ...createFixtureSchedule("review"),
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

  function getResponse({ id, options, queue }: FixtureDeck): QueueResponse {
    const counts: ReviewCounts = { new: 0, learning: 0, review: 0 };
    for (const card of queue) {
      counts[getCountKey(card.state)]++;
    }
    const card = queue[0];
    const deck = { id, ...options };
    return {
      card: card && {
        ...card,
        intervals: previewIntervals({
          scheduler: createTodayScheduler(deck),
          deck,
          card,
          now: new Date(),
        }),
      },
      counts,
    };
  }

  return {
    listDecks: async () => ({
      items: decks.map((deck) => ({
        id: deck.id,
        name: deck.name,
        counts: getResponse(deck).counts,
      })),
    }),
    createDeck: async ({ name }) => {
      await delay();
      const id = crypto.randomUUID();
      decks.push({ id, name, options: DEFAULT_OPTIONS, queue: [] });
      return { id };
    },
    getDeck: async ({ id }) => {
      const deck = findDeck(id);
      const { name, options } = deck;
      return { id, name, options, counts: getResponse(deck).counts };
    },
    updateDeck: async ({ id, name, options }) => {
      await delay();
      Object.assign(findDeck(id), { name, options });
      return { id };
    },
    deleteDeck: async ({ id }) => {
      await delay();
      decks.splice(decks.indexOf(findDeck(id)), 1);
      return { id };
    },
    getQueue: async ({ deckId }) => {
      await delay();
      return getResponse(findDeck(deckId));
    },
    reviewCard: async ({ id, rating }) => {
      await delay();
      const fixtureDeck = decks.find((deck) =>
        deck.queue.some((card) => card.id === id),
      )!;
      const { queue } = fixtureDeck;
      const index = queue.findIndex((card) => card.id === id);
      const [card] = queue.splice(index, 1);
      const deck = { id: fixtureDeck.id, ...fixtureDeck.options };
      const now = new Date();
      const { update } = scheduleReview({
        scheduler: createTodayScheduler(deck),
        deck,
        card,
        rating,
        now,
      });
      if (Date.parse(update.due) < now.getTime() + LEARN_AHEAD_MS) {
        queue.splice(Math.min(3, queue.length), 0, { ...card, ...update });
      }
      return getResponse(fixtureDeck);
    },
  };
}

/** The first bookmarks of each fixture video, in a mix of states */
async function createFixtureQueue(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
}): Promise<FixtureCard[]> {
  const histories = ["review", "new", "learning", "new"] as const;
  const queue: FixtureCard[] = [];
  for (const youtubeId of options.youtubeIds) {
    const session = await options.storage.getSession(youtubeId);
    for (const bookmark of session?.bookmarks.slice(0, 2) ?? []) {
      queue.push({
        id: `card-${queue.length}`,
        bookmarkId: bookmark.id,
        youtubeId,
        ...createFixtureSchedule(histories[queue.length % histories.length]),
      });
    }
  }
  return queue;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Past ratings that leave a card due now in each state, by how long ago they were */
const FIXTURE_REVIEWS = {
  new: [],
  learning: [{ rating: Rating.Again, age: MINUTE_MS }],
  review: [
    { rating: Rating.Good, age: 20 * DAY_MS },
    { rating: Rating.Good, age: 20 * DAY_MS - 10 * MINUTE_MS },
    { rating: Rating.Good, age: 18 * DAY_MS },
  ],
} satisfies Record<string, { rating: Grade; age: number }[]>;

/** The schedule of a card with these past ratings under the default options */
function createFixtureSchedule(
  history: keyof typeof FIXTURE_REVIEWS,
): CardSchedule {
  const deck = { id: "default", ...DEFAULT_OPTIONS };
  const now = new Date();
  const { card } = replayReviews({
    scheduler: createTodayScheduler(deck),
    deck,
    cardId: "fixture",
    reviews: FIXTURE_REVIEWS[history].map(({ rating, age }) => ({
      rating,
      reviewedAt: new Date(now.getTime() - age),
    })),
    now,
  });
  const { id: _id, ...schedule } = card;
  return schedule;
}

function createTodayScheduler(deck: SchedulerDeck) {
  return createScheduler({
    deck,
    dayStart: new Date(getTodayRange().start),
  });
}

/** Keeps the pending state visible, as a server round trip would */
function delay() {
  return new Promise((resolve) => setTimeout(resolve, 150));
}
