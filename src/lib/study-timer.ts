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

/** Measures the time the page is visible, pausing while it's hidden */
class VisibleStopwatch {
  /** The time of the stretches that have ended */
  private elapsedMs = 0;
  /** When the current stretch of visible time began, unset while hidden */
  private runningSince?: number;

  /** Starts measuring and returns the cleanup */
  start() {
    this.runningSince = isPageVisible() ? performance.now() : undefined;
    const onVisibilityChange = () => {
      const now = performance.now();
      if (this.runningSince !== undefined) {
        this.elapsedMs += now - this.runningSince;
      }
      this.runningSince = isPageVisible() ? now : undefined;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }

  getElapsedMs() {
    return (
      this.elapsedMs +
      (this.runningSince === undefined
        ? 0
        : performance.now() - this.runningSince)
    );
  }
}

function isPageVisible() {
  return document.visibilityState === "visible";
}
