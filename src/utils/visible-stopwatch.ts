/** Measures the time the page is visible, pausing while it's hidden */
export class VisibleStopwatch {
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
