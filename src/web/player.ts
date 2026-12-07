import type {
  PlayerFrameCommand,
  PlayerFrameEvent,
} from "../lib/player-frame.ts";
import {
  mountYouTubePlayer,
  type YouTubeEmbedPlayer,
} from "../lib/youtube-iframe-api.ts";

/** How often the position is sent while playing, which the extension extrapolates between */
const STATE_INTERVAL_MS = 250;

/**
 * Relays a YouTube player to whichever page frames this one. The page holds
 * nothing but the player, so any page may use it, and the state it reports is
 * only about the videos that page cued.
 */
function main() {
  const post = (event: PlayerFrameEvent) =>
    window.parent.postMessage(event, "*");
  let player: YouTubeEmbedPlayer | undefined;
  let commandCount = 0;
  const postState = () => {
    if (player) {
      post({
        type: "zamak-player:state",
        state: player.getPlayerState(),
        time: player.getCurrentTime(),
        commandCount,
      });
    }
  };

  mountYouTubePlayer({
    element: document.getElementById("player")!,
    onStateChange: postState,
    onReady: (readyPlayer) => {
      player = readyPlayer;
      window.addEventListener("message", (event) => {
        // The embed posts to this page too, and its messages aren't commands
        if (event.source === window.parent) {
          runCommand(readyPlayer, event.data);
          commandCount++;
          postState();
        }
      });
      setInterval(() => {
        if (readyPlayer.getPlayerState() === 1) {
          postState();
        }
      }, STATE_INTERVAL_MS);
      post({ type: "zamak-player:ready" });
    },
  });
}

function runCommand(player: YouTubeEmbedPlayer, command: PlayerFrameCommand) {
  switch (command.type) {
    case "zamak-player:cue": {
      player.cueVideoById({
        videoId: command.videoId,
        startSeconds: command.startSeconds,
      });
      break;
    }
    case "zamak-player:play": {
      player.playVideo();
      break;
    }
    case "zamak-player:pause": {
      player.pauseVideo();
      break;
    }
    case "zamak-player:seek": {
      player.seekTo(command.seconds);
      break;
    }
  }
}

main();
