import type {
  PlayerFrameCommand,
  PlayerFrameEvent,
} from "../../lib/player-frame.ts";
import type {
  MountYouTubePlayer,
  YouTubeEmbedPlayer,
} from "../../lib/youtube-iframe-api.ts";

/** YouTube's player states that the extension sets before the page reports them */
const PLAYER_STATE = { UNSTARTED: -1, PLAYING: 1, PAUSED: 2 };

/**
 * Mounts players that frame the server's player page, because an extension
 * page can't run YouTube's IFrame API. docs/concepts/extension-runtime.md describes the
 * page and its messages.
 */
export function createFramedPlayerMount(serverUrl: string): MountYouTubePlayer {
  const playerUrl = new URL("/player/", serverUrl);

  return ({ element, onReady }) => {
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

    function send(command: PlayerFrameCommand) {
      commandCount++;
      frame.contentWindow?.postMessage(command, playerUrl.origin);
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
        send({ type: "zamak-player:cue", videoId, startSeconds });
        setTime(startSeconds ?? 0);
      },
      playVideo: () => send({ type: "zamak-player:play" }),
      pauseVideo: () => {
        send({ type: "zamak-player:pause" });
        setTime(getCurrentTime());
        state = PLAYER_STATE.PAUSED;
      },
      seekTo: (seconds) => {
        send({ type: "zamak-player:seek", seconds });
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
        case "zamak-player:ready": {
          onReady(player);
          break;
        }
        case "zamak-player:state": {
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
}
