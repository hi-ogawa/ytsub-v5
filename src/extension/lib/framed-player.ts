import type {
  MountYouTubePlayer,
  YouTubeEmbedPlayer,
} from "../../lib/youtube-iframe-api.ts";

/**
 * The player page, on its own static host. docs/concepts/extension-runtime.md
 * describes it, and src/player/index.html is its side of the messages.
 */
export const PLAYER_URL = "https://zamak-player.hiro18181.workers.dev/";

/** The player functions that the player page calls on the extension's behalf */
type PlayerFrameMethod = "cueVideoById" | "playVideo" | "pauseVideo" | "seekTo";

/**
 * Events from the player page. `state` is YouTube's player state, `time` the
 * playback position when the page sent it, and `commandCount` how many
 * commands the page had run by then, so a state sent before the latest
 * command can be told apart.
 */
type PlayerFrameEvent =
  | { type: "ready" }
  | {
      type: "state";
      state: number;
      time: number;
      commandCount: number;
    };

/** YouTube's player states that the extension sets before the page reports them */
const PLAYER_STATE = { UNSTARTED: -1, PLAYING: 1, PAUSED: 2 };

/**
 * Mounts a player that frames the player page, because an extension page
 * can't run YouTube's IFrame API
 */
export const mountFramedPlayer: MountYouTubePlayer = ({ element, onReady }) => {
  const playerUrl = new URL(PLAYER_URL);

  const frame = document.createElement("iframe");
  frame.src = playerUrl.href;
  frame.allow = "autoplay; encrypted-media";
  frame.className = "h-full w-full border-0";
  element.appendChild(frame);

  // The page's last reported state, and the commands sent since. A command
  // updates the state right away, so the caption panel's loop doesn't act
  // on a position that the command already changed.
  let state = PLAYER_STATE.UNSTARTED;
  let time = 0;
  let receivedAt = performance.now();
  let commandCount = 0;

  function send<Method extends PlayerFrameMethod>(
    method: Method,
    args: Parameters<YouTubeEmbedPlayer[Method]>,
  ) {
    commandCount++;
    frame.contentWindow?.postMessage({ method, args }, playerUrl.origin);
  }

  function setTime(seconds: number) {
    time = seconds;
    receivedAt = performance.now();
  }

  function getCurrentTime() {
    return state === PLAYER_STATE.PLAYING
      ? time + (performance.now() - receivedAt) / 1000
      : time;
  }

  const player: YouTubeEmbedPlayer = {
    cueVideoById: ({ videoId, startSeconds }) => {
      send("cueVideoById", [{ videoId, startSeconds }]);
      setTime(startSeconds ?? 0);
    },
    playVideo: () => send("playVideo", []),
    pauseVideo: () => {
      send("pauseVideo", []);
      setTime(getCurrentTime());
      state = PLAYER_STATE.PAUSED;
    },
    seekTo: (seconds) => {
      send("seekTo", [seconds]);
      setTime(seconds);
    },
    getCurrentTime,
    getPlayerState: () => state,
    destroy: () => dispose(),
  };

  function onMessage(event: MessageEvent<PlayerFrameEvent>) {
    if (
      event.source !== frame.contentWindow ||
      event.origin !== playerUrl.origin
    ) {
      return;
    }
    switch (event.data.type) {
      case "ready": {
        onReady(player);
        break;
      }
      case "state": {
        if (event.data.commandCount === commandCount) {
          state = event.data.state;
          setTime(event.data.time);
        }
        break;
      }
    }
  }
  window.addEventListener("message", onMessage);

  function dispose() {
    window.removeEventListener("message", onMessage);
    frame.remove();
  }
  return { dispose };
};
