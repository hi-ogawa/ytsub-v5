import { type Grade, Rating, State } from "ts-fsrs";
import type { CaptionStorage } from "../../lib/caption-storage.ts";
import {
  getCountKey,
  type QueueCard,
  type QueueResponse,
  type ReviewCounts,
  type ReviewSource,
} from "../../lib/review-source.ts";

const DECK = { id: "default", name: "Default" };

/**
 * A fake of the server's deck and card routes over the fixture sessions, for
 * the preview. It rotates cards rather than scheduling them: a card still in
 * its learning steps comes back three cards later, standing in for the
 * server's learn-ahead.
 */
export async function createPreviewReviewSource(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
}): Promise<ReviewSource> {
  const queue = await createFixtureQueue(options);

  function getResponse(): QueueResponse {
    const counts: ReviewCounts = { new: 0, learning: 0, review: 0 };
    for (const card of queue) {
      counts[getCountKey(card.state)]++;
    }
    return { card: queue[0], counts };
  }

  return {
    listDecks: async () => ({
      items: [{ ...DECK, counts: getResponse().counts }],
    }),
    getQueue: async () => {
      await delay();
      return getResponse();
    },
    reviewCard: async ({ id, rating }) => {
      await delay();
      const index = queue.findIndex((card) => card.id === id);
      const [card] = queue.splice(index, 1);
      const next = getNextCard(card, rating);
      if (next) {
        queue.splice(Math.min(3, queue.length), 0, next);
      }
      return getResponse();
    },
  };
}

/** The first bookmarks of each fixture video, in a mix of states */
async function createFixtureQueue(options: {
  storage: CaptionStorage;
  youtubeIds: string[];
}): Promise<(QueueCard & { step: number })[]> {
  const states = [State.Review, State.New, State.Learning, State.New];
  const queue: (QueueCard & { step: number })[] = [];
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
  card: QueueCard & { step: number },
  rating: Grade,
): (QueueCard & { step: number }) | undefined {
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
      return rating === Rating.Again ? card : undefined;
    }
    case State.Review: {
      return rating === Rating.Again
        ? { ...card, state: State.Relearning, step: 0 }
        : undefined;
    }
  }
}

/** Keeps the pending state visible, as a server round trip would */
function delay() {
  return new Promise((resolve) => setTimeout(resolve, 150));
}
