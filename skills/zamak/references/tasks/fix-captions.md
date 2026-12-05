# Fix captions

This task needs an agent with a shell and `yt-dlp`. The video has no manual Korean track, so its Korean captions are auto-generated (ASR) or machine-translated from another track. Fix the Korean and align it to an official track, so each row pairs one Korean line with its English line.

The video and its bookmarks come from a prompt or from the server, as [Read and Write Data](../../SKILL.md#read-and-write-data) describes. For this task:

- The tracks come from "Fetch and Assess". A prompt also lists the tracks the app sees, but that list can miss official tracks.
- The captions are the rows to replace. Build the new rows from the fetched tracks, not from these.
- Each bookmark's `captionIdx` and `offset` point into those old rows, and its `context` shows where the word was before the fix.

Follow [Pair a Video's Captions](../pair-captions.md). Run "Fetch and Assess" to get the tracks, then produce `captions.json` as Scenario B describes. For a song with official lyrics, follow Scenario F instead. When the user asks to use the captions burned into the picture, follow Scenario G. Move the existing bookmarks to the new rows, as "Move Bookmarks to the New Rows" describes, and keep each bookmark's `id` in `bookmarks.json`.

```json
{
  "video": { "vssId1": "a.ko", "vssId2": ".en" },
  "captions": [{ "begin": 1.2, "end": 3.4, "text1": "...", "text2": "..." }],
  "bookmarks": [
    { "id": "...", "captionIdx": 5, "offset": 3, "text": "쌍꺼풀" },
    {
      "captionIdx": 8,
      "offset": 0,
      "text": "어이없다",
      "translation": "absurd, dumbfounded",
      "etymology": "",
      "notes": ""
    }
  ]
}
```

- `video`: the ids of the tracks that `text1` and `text2` were built from, as [Create a video](create-video.md) describes. The app keeps its own ids for any left out.
- `captions`: the rows of `captions.json` in order, with `begin` and `end` in seconds
- `bookmarks`: the `bookmarks.json` that passed the offset check, one entry for each existing bookmark, with `id`, `captionIdx`, `offset`, and `text`. `text` is the word as it reads now, which differs from before when the fix changed it. The app keeps its own `translation`, `etymology`, and `notes` for these bookmarks, so leave them out.

When the user also asks for vocabulary, pick it from the new rows as [Add bookmarks](add-bookmarks.md) describes, and add each pick to `bookmarks` without an `id`. A new entry has `captionIdx`, `offset`, `text`, `side` (0 for Korean, the default), and the `translation`, `etymology`, and `notes` that [Vocab Fields](../vocab-fields.md) describes. Check its offset the same way as for the existing bookmarks.

When the user asks for Add bookmarks after this result, pick from its `captions`, because the rows in the prompt are out of date. Each `captionIdx` is then a position in those `captions`, and the user has to import this result before the new one.

The app replaces all caption rows with the result's, moves each existing bookmark to its new position, and adds the new ones. It rejects the whole result if any existing bookmark is missing or any entry's `text` isn't at its `offset`.

## Write the Result to the Server

When the data came from the server, or the user asks for the result to go straight there, write the whole video with `videos/importVideo`, as [Use the Server API](../server-api.md#replace-or-create-a-video) describes. Send `captions.json` and `bookmarks.json`, with any new picks added, rather than the result, whose fields differ.

- With a prompt, take each existing bookmark's `translation`, `etymology`, and `notes` from it, because it has the user's latest copy from the app. The server's copy is from their last push, as [Sync With the App](../server-api.md#sync-with-the-app) describes.
- When the server has the video, take its `vssId1` and `vssId2` from `getFullSession`. With a prompt, also compare the server's bookmarks with the prompt's. A bookmark or a filled field that only the server has may be an API edit that the user hasn't pulled, or something they removed in the app. `importVideo` would delete it, so ask the user whether to keep it.
- When it doesn't, `importVideo` creates it, with the metadata and track ids that [Create a video](create-video.md) describes.

The new rows reach the app when the user pulls.
