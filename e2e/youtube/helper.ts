import { expect, type Locator } from "@playwright/test";

/** Billlie's "cloud palace", a real video with manual ko and en subtitles */
export const REAL_VIDEO = {
  youtubeId: "7GU_VQfgMT0",
  title: "Billlie | 'cloud palace' 𝐁efore sunrise live",
  channelName: "Billlie",
  channelId: "UCyc9sUCxELTDK9vELO5Fzeg",
  duration: 210,
};

/**
 * Wait until a real YouTube `<video>` plays on from `startSeconds`. Its time
 * passing the start, rather than `paused` alone, shows that playback runs,
 * because a video still buffering after a seek isn't paused either.
 */
export async function expectPlayingFrom(video: Locator, startSeconds: number) {
  await expect
    .poll(async () => {
      const { paused, currentTime } = await video.evaluate(
        (element: HTMLVideoElement) => ({
          paused: element.paused,
          currentTime: element.currentTime,
        }),
      );
      return {
        paused,
        playingOn: currentTime > startSeconds && currentTime < startSeconds + 3,
      };
    })
    .toEqual({ paused: false, playingOn: true });
}
