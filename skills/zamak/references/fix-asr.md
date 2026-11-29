# Fix & Align ASR

This task needs an agent with a shell and `yt-dlp`. The video has no manual Korean track, so its Korean captions are auto-generated (ASR) or machine-translated from another track. The task fixes the Korean and aligns it to an official track, so each row pairs one Korean line with its English line.

The prompt carries:

- the video ID and title
- the tracks the app sees, each with its `vssId`, language, source (manual, ASR, or translated), and whether it is the current `text1` or `text2`. The app's list can miss official tracks, which the track list from "Fetch and Assess" shows.
- the existing bookmarks. `captionIndex` points into the current rows, and `context` is the current row text, which shows where each word was before the fix. `side` is 0 for a Korean word and 1 for an English one.

The work follows [Generate import.json](generate-import-json.md): "Fetch and Assess" gets the tracks, and Scenario B produces `captions.json`. A song with official lyrics is Scenario F instead, and the captions burned into the picture, when the user asks for them, are Scenario G. The existing bookmarks are re-anchored to the new rows rather than picked again, as "Re-anchor Existing Bookmarks" describes, and each keeps its `id` in `bookmarks.json`. "Assemble import.json" doesn't apply, because the result goes into the app instead.

```json
{
  "type": "fix-asr",
  "captions": [{ "begin": 1.2, "end": 3.4, "text1": "...", "text2": "..." }],
  "bookmarks": [
    { "id": "...", "captionIndex": 5, "offset": 3, "text": "쌍꺼풀" },
    {
      "captionIndex": 8,
      "offset": 0,
      "text": "어이없다",
      "translation": "absurd, dumbfounded",
      "etymology": "",
      "notes": ""
    }
  ]
}
```

- `captions`: the rows of `captions.json` in order, with `begin` and `end` in seconds
- `bookmarks`: the `bookmarks.json` that passed the offset check, one entry for each existing bookmark, with `id`, `text`, `offset`, and `captionIdx` renamed to `captionIndex`. `text` is the word as it reads now, which differs from before when the fix changed it.

When the user also asks for vocabulary, picks come from the new rows as [Pick & Fill](pick-fill.md) describes, and each one goes into `bookmarks` without an `id`. A new entry has `captionIndex`, `offset`, `text`, `side` (0 for Korean, the default), and the `translation`, `etymology`, and `notes` that [Vocab Fields](vocab-fields.md) describes. Its offset is checked the same way as for the existing bookmarks.

The app replaces all caption rows with the result's, moves each existing bookmark to its new position, and adds the new ones. It rejects the whole result if any existing bookmark is missing or any entry's `text` isn't at its `offset`.

## Write the Result to the Server

The user can also ask for the result to go straight to the server instead of being returned. Then `videos/importVideo` writes the whole video, as [Use the Server API](server-api.md#replace-or-create-a-video) describes. It takes `captions.json` rather than the result's `captions`, because it needs each row's `idx`. It also recreates the bookmarks, so it takes `bookmarks.json`, with each bookmark's `captionIdx` and the rest of its fields rather than an `id`.

- When the server has the video, its bookmarks carry the `translation`, `etymology`, and `notes` that the prompt leaves out, so those come from `getFullSession`, along with the video's `vssId1` and `vssId2`. The server's bookmarks are the ones from the user's last push, as [Sync With the App](server-api.md#sync-with-the-app) describes, so a bookmark made in the app since then has no server copy to take them from.
- When it doesn't, `importVideo` creates it, with the metadata from "Write Metadata" in [Generate import.json](generate-import-json.md), and `vssId1` and `vssId2` from "Caption Track IDs (vssId)" there. If the prompt lists bookmarks, their translations exist only in the app, because the prompt leaves them out. A video created from the prompt has those bookmarks without translations, and a pull would replace the user's copy with it. Once the user pushes, the server has the video and its translations, which is the case above.

The new rows reach the app when the user pulls.
