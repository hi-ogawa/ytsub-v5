# Fix captions

This task needs an agent with a shell and `yt-dlp`. The video has no manual Korean track, so its Korean captions are auto-generated (ASR) or machine-translated from another track. Fix the Korean and align it to an official track, so each row pairs one Korean line with its English line.

[Data in a Prompt](../SKILL.md#data-in-a-prompt) describes what the prompt carries. For this task:

- The caption tracks can miss official tracks, so check the track list from "Fetch and Assess" too.
- The captions are the rows to replace. They have no end times and only whole seconds, so the new rows are built from the fetched tracks.
- Each bookmark's `captionIndex` and `offset` point into those old rows, and its `context` shows where the word was before the fix.

Follow [Pair a Video's Captions](pair-captions.md). Run "Fetch and Assess" to get the tracks, then produce `captions.json` as Scenario B describes. For a song with official lyrics, follow Scenario F instead. When the user asks to use the captions burned into the picture, follow Scenario G. Re-anchor the existing bookmarks to the new rows, as "Re-anchor Existing Bookmarks" describes, and keep each bookmark's `id` in `bookmarks.json`.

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
- `bookmarks`: the `bookmarks.json` that passed the offset check, one entry for each existing bookmark, with `id`, `text`, `offset`, and `captionIdx` renamed to `captionIndex`. `text` is the word as it reads now, which differs from before when the fix changed it. The app keeps its own `translation`, `etymology`, and `notes` for these bookmarks, so leave them out.

When the user also asks for vocabulary, pick it from the new rows as [Add bookmarks](add-bookmarks.md) describes, and add each pick to `bookmarks` without an `id`. A new entry has `captionIndex`, `offset`, `text`, `side` (0 for Korean, the default), and the `translation`, `etymology`, and `notes` that [Vocab Fields](vocab-fields.md) describes. Check its offset the same way as for the existing bookmarks.

The app replaces all caption rows with the result's, moves each existing bookmark to its new position, and adds the new ones. It rejects the whole result if any existing bookmark is missing or any entry's `text` isn't at its `offset`.

## Write the Result to the Server

The user can ask for the result to go straight to the server instead of being returned. Then write the whole video with `videos/importVideo`, as [Use the Server API](server-api.md#replace-or-create-a-video) describes. Send `captions.json` and `bookmarks.json`, with any new picks added, rather than the result, whose fields differ.

- Take each existing bookmark's `translation`, `etymology`, and `notes` from the prompt, because it has the user's latest copy from the app. The server's copy is from their last push, as [Share a Video With the App](server-api.md#share-a-video-with-the-app) describes.
- When the server has the video, take its `vssId1` and `vssId2` from `getFullSession`, and compare its bookmarks with the prompt's. A bookmark or a filled field that only the server has may be an API edit that the user hasn't pulled, or something they removed in the app. `importVideo` would delete it, so ask the user whether to keep it.
- When it doesn't, `importVideo` creates it, with the metadata and track ids that [Create a New Video](server-api.md#create-a-new-video) describes.

A prompt from an older extension, which names the task Fix & Align ASR, leaves out those three fields. Take them from `getFullSession` instead. When the server lacks the video or one of the prompt's bookmarks, they exist only in the app, and a pull would replace the user's copy with one that lacks them. So ask the user to push first.

The new rows reach the app when the user pulls.
