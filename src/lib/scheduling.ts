import { State } from "ts-fsrs";

/** Cards left today in each of Anki's three queues */
export type ReviewCounts = { new: number; learning: number; review: number };

/** The count a card in this state belongs to, where relearning counts as learning */
export function getCountKey(state: State): keyof ReviewCounts {
  switch (state) {
    case State.New: {
      return "new";
    }
    case State.Learning:
    case State.Relearning: {
      return "learning";
    }
    case State.Review: {
      return "review";
    }
  }
}
