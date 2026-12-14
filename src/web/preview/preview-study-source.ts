import { type Grade, Rating, State } from "ts-fsrs";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import {
  createEmptyReviewDay,
  type DeckEdit,
  type DeckOptions,
  type DeckSource,
  type DeckStats,
  mapToCardStageType,
  type StudyCard,
  type StudyQueueState,
  type RatingCounts,
  type RatingIntervals,
  type StudyCounts,
  type StudySource,
  STATS_DAYS,
  type StatsSource,
} from "../../lib/scheduling.ts";
import { DAY_MS, MINUTE_MS } from "../../utils/date.ts";

const DEFAULT_STATS: DeckStats = {
  cards: {
    counts: { new: 120, learning: 8, review: 812 },
    due: [
      62, 35, 44, 21, 38, 29, 33, 24, 18, 27, 15, 22, 12, 19, 16, 9, 14, 11, 17,
      8, 12, 6, 10, 13, 5, 9, 7, 11, 4, 8,
    ],
    dailyLoad: 23.4,
  },
  reviews: {
    days: [
      22, 18, 31, 27, 0, 34, 29, 33, 38, 26, 41, 35, 30, 0, 0, 58, 44, 39, 47,
      36, 52, 43, 48, 40, 55, 46, 51, 38, 57, 49,
    ].map((review, i) =>
      review === 0
        ? createEmptyReviewDay()
        : {
            new: splitByRating(i % 6 === 2 ? 10 : 20, {
              again: 0.4 + (i % 3) * 0.1,
              hard: 0.05,
              easy: 0.05,
            }),
            learning: splitByRating(14 + ((i * 7) % 13), {
              again: 0.15,
              hard: 0.1,
              easy: 0,
            }),
            review: splitByRating(review, {
              again: 0.02 + (i % 4) * 0.01,
              hard: 0.02,
              easy: 0.02,
            }),
          },
    ),
    retention: { remembered: 1003, total: 1067 },
  },
};

/** Rounded shares of `total` for each rating but Good, which takes the rest */
function splitByRating(
  total: number,
  shares: Omit<RatingCounts, "good">,
): RatingCounts {
  const again = Math.round(total * shares.again);
  const hard = Math.round(total * shares.hard);
  const easy = Math.round(total * shares.easy);
  return { again, hard, good: total - again - hard - easy, easy };
}

type FixtureCard = Omit<StudyCard, "intervals"> & { step: number };

type FixtureDeck = DeckEdit & {
  queue: FixtureCard[];
  /** Learning cards due later today, the next handed out in 12 minutes */
  upcomingLearningCount?: number;
};

/** The server's defaults for a new deck */
const DEFAULT_OPTIONS: DeckOptions = {
  newPerDay: 20,
  reviewsPerDay: 200,
  learningSteps: ["1m", "10m"],
  relearningSteps: ["10m"],
  desiredRetention: 0.9,
  reviewCardOrder: "due",
  newCardOrder: "added",
};

/**
 * A fake of the server's deck and card routes over the fixture sessions, for
 * the preview. Besides the default deck, which rotates through the fixture
 * bookmarks, a finished deck, a finished deck with learning cards later today,
 * and a deck whose card is on a video that isn't on this device show those
 * states without studying to them. It rotates cards
 * rather than scheduling them: a card still in its learning steps comes back
 * three cards later, standing in for the server's learn-ahead. Deck options are
 * kept but don't change the queue. The default deck's stats are made up, for a larger
 * deck, and the other decks' stats count their queues and have no reviews.
 */
export async function createPreviewStudySource(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
  serverOnlyYoutubeId: string;
}): Promise<DeckSource & StudySource & StatsSource> {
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
      id: "upcoming-learning",
      name: "Learning later today",
      options: DEFAULT_OPTIONS,
      queue: [],
      upcomingLearningCount: 2,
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
  ];

  function findDeck(deckId: string) {
    const deck = decks.find((entry) => entry.id === deckId);
    if (!deck) {
      throw new Error(`Unknown deck: ${deckId}`);
    }
    return deck;
  }

  function getStudyQueueState(queue: FixtureCard[]): StudyQueueState {
    const counts: StudyCounts = { new: 0, learning: 0, review: 0 };
    for (const card of queue) {
      counts[mapToCardStageType(card.state)]++;
    }
    const card = queue[0];
    return {
      card: card && { ...card, intervals: getIntervals(card) },
      counts,
    };
  }

  // The card as it was before the review
  let lastReview: { card: FixtureCard; queue: FixtureCard[] } | undefined;

  return {
    listDecks: async () => ({
      items: decks.map(({ id, name, queue }) => ({
        id,
        name,
        counts: getStudyQueueState(queue).counts,
      })),
    }),
    createDeck: async ({ name }) => {
      await delay();
      const id = crypto.randomUUID();
      decks.push({ id, name, options: DEFAULT_OPTIONS, queue: [] });
      return { id };
    },
    getDeck: async ({ id }) => {
      const { name, options, queue } = findDeck(id);
      return { id, name, options, counts: getStudyQueueState(queue).counts };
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
    getStudyQueue: async ({ deckId }) => {
      await delay();
      const { queue, upcomingLearningCount } = findDeck(deckId);
      return {
        ...getStudyQueueState(queue),
        upcomingLearning: upcomingLearningCount
          ? {
              count: upcomingLearningCount,
              nextReadyAt: new Date(Date.now() + 12 * MINUTE_MS).toISOString(),
            }
          : undefined,
      };
    },
    rateCard: async ({ id, rating }) => {
      await delay();
      const queue = decks.find((deck) =>
        deck.queue.some((card) => card.id === id),
      )!.queue;
      const index = queue.findIndex((card) => card.id === id);
      const [card] = queue.splice(index, 1);
      lastReview = { card, queue };
      const next = getNextCard(card, rating);
      if (next) {
        queue.splice(Math.min(3, queue.length), 0, next);
      }
      return getStudyQueueState(queue);
    },
    undoRating: async ({ id }) => {
      await delay();
      const { card, queue } = lastReview!;
      const index = queue.findIndex((entry) => entry.id === id);
      if (index >= 0) {
        queue.splice(index, 1);
      }
      queue.unshift(card);
      return getStudyQueueState(queue);
    },
    getStats: async ({ id }) => {
      if (id === "default") {
        return DEFAULT_STATS;
      }
      const { counts } = getStudyQueueState(findDeck(id).queue);
      const due = Array.from({ length: STATS_DAYS }, () => 0);
      due[0] = counts.learning + counts.review;
      return {
        cards: { counts, due, dailyLoad: 0 },
        reviews: {
          days: Array.from({ length: STATS_DAYS }, createEmptyReviewDay),
          retention: { remembered: 0, total: 0 },
        },
      };
    },
  };
}

/**
 * The first bookmark and the one with the longest notes of each fixture video,
 * in a mix of states. A long note shows the bookmark section cut off with its
 * expand button.
 */
async function createFixtureQueue(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
}): Promise<FixtureCard[]> {
  const states = [State.Review, State.New, State.Learning, State.New];
  const queue: FixtureCard[] = [];
  for (const youtubeId of options.youtubeIds) {
    const session = await options.storage.getSession(youtubeId);
    const [first, ...rest] = session?.bookmarks ?? [];
    const longest = rest.toSorted(
      (a, b) => (b.notes?.length ?? 0) - (a.notes?.length ?? 0),
    )[0];
    for (const bookmark of [first, longest].filter((b) => b !== undefined)) {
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
