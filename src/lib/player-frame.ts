// Messages between the extension's pages and the player page that they frame.
// The player page is deployed with the server while published extensions keep
// their copy, so a change here has to keep working with both.

/** Commands from the extension's page, one per player function */
export type PlayerFrameCommand =
  | { type: "zamak-player:cue"; videoId: string; startSeconds?: number }
  | { type: "zamak-player:play" }
  | { type: "zamak-player:pause" }
  | { type: "zamak-player:seek"; seconds: number };

/**
 * Events from the player page. `state` is YouTube's player state, and `time`
 * the playback position when the page sent it.
 */
export type PlayerFrameEvent =
  | { type: "zamak-player:ready" }
  | { type: "zamak-player:state"; state: number; time: number };
