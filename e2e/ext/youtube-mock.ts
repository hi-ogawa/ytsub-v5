import type { BrowserContext, Route } from "@playwright/test";

/** The caption tracks every mocked video has */
const TRACKS = [
  { vssId: ".en", languageCode: "en", name: "English" },
  { vssId: ".ja", languageCode: "ja", name: "Japanese" },
  { vssId: ".ko", languageCode: "ko", name: "Korean" },
  {
    vssId: "a.ko",
    languageCode: "ko",
    kind: "asr",
    name: "Korean (auto-generated)",
  },
  { vssId: ".es", languageCode: "es", name: "Spanish" },
];

/** The number of rows in each mocked track. Row `i` runs from `2 * i + 2` to `2 * i + 4` seconds, so nothing shows before the first row */
export const MOCK_ROW_COUNT = 40;

/**
 * The text of a mocked caption row: three words, such as `ko-0a ko-0b ko-0c`
 * for the first Korean row, so a row and a word within it read off the text
 */
export function getMockCaptionText(languageCode: string, index: number) {
  return ["a", "b", "c"]
    .map((letter) => `${languageCode}-${index}${letter}`)
    .join(" ");
}

/**
 * Serve youtube.com with a generated video for any id, whose title and channel
 * are `title-<id>` and `channel-<id>`. The watch page
 * carries only what the content script reads: `ytcfg` and a `<video>`. The
 * video has no source, so `play()` only clears `paused` and `currentTime` stays
 * where the last seek put it, which lets tests assert exact times.
 * Changes to the real page or API shape are covered by `pnpm test-e2e --project=youtube`.
 *
 * A status line under the video mirrors its play state and current time, so
 * trace snapshots show what the player did between assertions.
 */
export async function mockYouTube(context: BrowserContext) {
  await context.route("https://www.youtube.com/**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname) {
      case "/watch": {
        await route.fulfill({ contentType: "text/html", body: WATCH_HTML });
        return;
      }
      case "/youtubei/v1/player": {
        const { videoId: youtubeId } = route.request().postDataJSON();
        await fulfillPlayer(route, youtubeId);
        return;
      }
      case "/api/timedtext": {
        const track = TRACKS.find(
          (track) => track.vssId === url.searchParams.get("vssId"),
        )!;
        await route.fulfill({
          json: {
            events: Array.from({ length: MOCK_ROW_COUNT }, (_, i) => ({
              tStartMs: (i + 1) * 2000,
              dDurationMs: 2000,
              segs: [{ utf8: getMockCaptionText(track.languageCode, i) }],
            })),
          },
        });
        return;
      }
      default: {
        await route.abort();
      }
    }
  });
}

const WATCH_HTML = `<!doctype html>
<html>
  <head>
    <script>window.ytcfg = { data_: { VISITOR_DATA: "e2e-visitor" } };</script>
    <style>
      body { margin: 0; font-family: sans-serif; color: #888; }
      header { height: 56px; border-bottom: 1px dashed #ccc; padding: 0 24px; line-height: 56px; }
      main { padding: 24px; width: 60%; }
      video { display: block; width: 100%; aspect-ratio: 16 / 9; background: #ddd; }
      .line { height: 16px; margin-top: 12px; background: #eee; }
      #playback { display: block; margin-top: 12px; font: bold 28px monospace; color: #222; }
    </style>
  </head>
  <body>
    <header>Mock YouTube (e2e/ext/youtube-mock.ts)</header>
    <main>
      <video></video>
      <output id="playback"></output>
      <div class="line" style="width: 70%"></div>
      <div class="line" style="width: 40%"></div>
    </main>
    <script>
      // A source-less video fires no seeked or timeupdate events, so poll it.
      {
        const video = document.querySelector("video");
        const status = document.getElementById("playback");
        (function render() {
          const text = \`\${video.paused ? "paused" : "playing"} at \${video.currentTime.toFixed(2)}s\`;
          if (status.textContent !== text) status.textContent = text;
          requestAnimationFrame(render);
        })();
      }
    </script>
  </body>
</html>
`;

async function fulfillPlayer(route: Route, youtubeId: string) {
  await route.fulfill({
    json: {
      videoDetails: {
        videoId: youtubeId,
        title: `title-${youtubeId}`,
        author: `channel-${youtubeId}`,
        channelId: `channel-id-${youtubeId}`,
        lengthSeconds: String((MOCK_ROW_COUNT + 1) * 2),
      },
      captions: {
        playerCaptionsTracklistRenderer: {
          captionTracks: TRACKS.map((track) => ({
            baseUrl: `https://www.youtube.com/api/timedtext?${new URLSearchParams({ v: youtubeId, vssId: track.vssId })}`,
            languageCode: track.languageCode,
            kind: track.kind,
            name: { simpleText: track.name },
            vssId: track.vssId,
          })),
        },
      },
    },
  });
}
