import { VisibleStopwatch } from "../utils/visible-stopwatch.ts";

/**
 * Times a card's front and back while the page is visible. Losing window
 * focus doesn't pause it, because clicking the YouTube embed on the back moves
 * focus into its iframe.
 */
export class StudyTimer {
  private stopwatch = new VisibleStopwatch();
  private frontMs = 0;

  /** Starts timing the front and returns the cleanup */
  start() {
    return this.stopwatch.start();
  }

  /** Ends the front and starts the back */
  flip() {
    this.frontMs = this.stopwatch.getElapsedMs();
  }

  getTimes(): { frontMs: number; backMs: number } {
    const totalMs = this.stopwatch.getElapsedMs();
    return {
      frontMs: Math.round(this.frontMs),
      backMs: Math.round(totalMs - this.frontMs),
    };
  }
}
