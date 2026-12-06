import type { APIRequestContext } from "@playwright/test";
import { type Grade, State } from "ts-fsrs";
import { DAY_MS, HOUR_MS } from "../src/utils/date.ts";
import {
  callApi,
  DEFAULT_TRACK_FIELDS,
  setServerCardState,
  uid,
} from "./helper.ts";

type DayRange = { start: string; end: string };

/** Import a video with one bookmark per caption row and return the bookmark ids */
export async function importBookmarks(
  request: APIRequestContext,
  count: number,
): Promise<string[]> {
  const ids = Array.from({ length: count }, () => crypto.randomUUID());
  await callApi(request, "videos/importVideo", {
    video: { youtubeId: `cards-${uid()}`, title: "V", ...DEFAULT_TRACK_FIELDS },
    captions: ids.map((_, i) => ({
      idx: i,
      begin: i,
      end: i + 1,
      text1: `단어${i}`,
      text2: `word${i}`,
    })),
    bookmarks: ids.map((id, i) => ({ id, text: `단어${i}`, captionIdx: i })),
  });
  return ids;
}

/**
 * A card to create, either new or put straight into a state, with its due time
 * as milliseconds from now
 */
type CardSetup =
  | { state: typeof State.New }
  | { state: Exclude<State, typeof State.New>; due: number };

/** Create a deck with a card on a new bookmark for each of `cards` */
export async function createDeckWithCards(
  request: APIRequestContext,
  { name, cards }: { name: string; cards: CardSetup[] },
) {
  const deck = await callApi(request, "decks/createDeck", { name });
  const bookmarkIds = await importBookmarks(request, cards.length);
  const { created } = await callApi(request, "cards/createCards", {
    deckId: deck.id,
    bookmarkIds,
  });
  const cardIds: string[] = created.map((card: { id: string }) => card.id);
  const now = Date.now();
  for (const [i, card] of cards.entries()) {
    if ("due" in card) {
      await setServerCardState(cardIds[i], {
        state: card.state,
        due: new Date(now + card.due).toISOString(),
      });
    }
  }
  return { deck, bookmarkIds, cardIds };
}

/** Import one card per history of ratings, made a day apart from 10 days ago, and return the card ids */
export async function importCards(
  request: APIRequestContext,
  {
    deckId,
    dayStart,
    histories,
  }: { deckId: string; dayStart: string; histories: Grade[][] },
): Promise<string[]> {
  const bookmarkIds = await importBookmarks(request, histories.length);
  const start = Date.now() - 10 * DAY_MS;
  const { created } = await callApi(request, "cards/importCards", {
    deckId,
    dayStart,
    items: histories.map((ratings, i) => ({
      bookmarkId: bookmarkIds[i],
      reviews: ratings.map((rating, day) => ({
        rating,
        reviewedAt: new Date(start + day * DAY_MS).toISOString(),
      })),
    })),
  });
  return created.map((card: { id: string }) => card.id);
}

/** Get the deck's queue for `dayRange`, which defaults to a day around now */
export function getQueue(
  request: APIRequestContext,
  {
    deckId,
    dayRange = createTodayRange(),
  }: { deckId: string; dayRange?: DayRange },
) {
  return callApi(request, "cards/getQueue", { deckId, dayRange });
}

/** A day that started an hour ago */
export function createTodayRange() {
  return createRangeFromNow({ startHours: -1, endHours: 23 });
}

/** A range between two times relative to now, in hours */
export function createRangeFromNow({
  startHours,
  endHours,
}: {
  startHours: number;
  endHours: number;
}): DayRange {
  const toTime = (hours: number) =>
    new Date(Date.now() + hours * HOUR_MS).toISOString();
  return { start: toTime(startHours), end: toTime(endHours) };
}

/** The days from a card's last review to its due time */
export function getIntervalDays(card: { due: string; lastReview: string }) {
  return (Date.parse(card.due) - Date.parse(card.lastReview)) / DAY_MS;
}
