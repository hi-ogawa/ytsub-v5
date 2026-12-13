/**
 * Times a card's front and back while the page is visible. Losing window
 * focus doesn't pause it, because clicking the YouTube embed on the back moves
 * focus into its iframe.
 */
export class ReviewTimer {
  private side: "front" | "back" = "front";
  private frontMs = 0;
  private backMs = 0;
  /** When the current stretch of visible time began, unset while hidden */
  private countedFrom?: number;

  /** Ends the front and starts the back */
  flip() {
    this.count();
    this.side = "back";
  }

  getTimes(): { frontMs: number; backMs: number } {
    this.count();
    return {
      frontMs: Math.round(this.frontMs),
      backMs: Math.round(this.backMs),
    };
  }

  /**
   * Starts timing the front, paused while the page is hidden, and returns the
   * cleanup
   */
  start() {
    this.countedFrom = isPageVisible() ? performance.now() : undefined;
    const onVisibilityChange = () => this.count();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }

  /** Adds the visible time since the last count to the current side */
  private count() {
    const now = performance.now();
    if (this.countedFrom !== undefined) {
      const elapsed = now - this.countedFrom;
      if (this.side === "front") {
        this.frontMs += elapsed;
      } else {
        this.backMs += elapsed;
      }
    }
    this.countedFrom = isPageVisible() ? now : undefined;
  }
}

function isPageVisible() {
  return document.visibilityState === "visible";
}
