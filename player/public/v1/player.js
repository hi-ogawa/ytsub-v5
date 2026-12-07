// Relays a YouTube player to whichever page frames this one, for extension
// pages, which can't run YouTube's IFrame API. The page holds nothing but the
// player, so any page may use it, and the state it reports is only about the
// videos that page cued.
//
// Published extensions frame this path, so a change that breaks its messages
// goes to a new path. src/extension/lib/framed-player.ts is the other side and
// types the messages.

/** How often the position is sent while playing, which the framing page projects forward between */
const STATE_INTERVAL_MS = 250;

/** YouTube's `YT.PlayerState.PLAYING` */
const PLAYING = 1;

let commandCount = 0;

function post(event) {
  window.parent.postMessage(event, "*");
}

function postState(player) {
  post({
    type: "zamak-player:state",
    state: player.getPlayerState(),
    time: player.getCurrentTime(),
    commandCount,
  });
}

function runCommand(player, command) {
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

// Called by YouTube's script once `YT` is usable
window.onYouTubeIframeAPIReady = () => {
  const player = new YT.Player(document.getElementById("player"), {
    width: "100%",
    height: "100%",
    events: {
      onReady: () => {
        window.addEventListener("message", (event) => {
          // The embed posts to this page too, and its messages aren't commands
          if (event.source === window.parent) {
            runCommand(player, event.data);
            commandCount++;
            postState(player);
          }
        });
        setInterval(() => {
          if (player.getPlayerState() === PLAYING) {
            postState(player);
          }
        }, STATE_INTERVAL_MS);
        post({ type: "zamak-player:ready" });
      },
      onStateChange: () => postState(player),
    },
  });
};
