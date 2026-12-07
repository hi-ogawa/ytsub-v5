import type {
  PlayerFrameCommand,
  PlayerFrameEvent,
} from "../lib/player-frame.ts";
import {
  mountYouTubePlayer,
  type YouTubeEmbedPlayer,
} from "../lib/youtube-iframe-api.ts";

/**
 * The extension's store and development builds, the only pages this page
 * serves. `public/_headers` lets only them frame it.
 */
const EXTENSION_ORIGINS = [
  "chrome-extension://gkonhebhbkfoeggebiipfbblfecdbabn",
  "chrome-extension://ehpiiciihgfigiocljcmapfenghjhhel",
];

/** How often the position is sent while playing, which the extension extrapolates between */
const STATE_INTERVAL_MS = 250;

function main() {
  // Chrome lists the framing page's origin here, and the extension runs only
  // in Chrome
  const origin = location.ancestorOrigins[0];
  if (window.parent === window || !EXTENSION_ORIGINS.includes(origin)) {
    return;
  }
  const post = (event: PlayerFrameEvent) =>
    window.parent.postMessage(event, origin);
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
        if (event.source === window.parent && event.origin === origin) {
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
