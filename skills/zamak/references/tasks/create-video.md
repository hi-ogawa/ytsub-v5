# Create a video

This task needs an agent with a shell, `yt-dlp`, and the user's login. It creates a video on the server from its YouTube subtitles, without the app, and the user then pulls it into the app.

Make the rows as [Pair a Video's Captions](../pair-captions.md) describes. It leaves `yt.json` and `captions.json` in the scratch directory.

Pick vocabulary from the rows as [Add bookmarks](add-bookmarks.md) describes, and save the picks as `bookmarks.json`, or save `[]` when the user wants none. Each pick needs a new `id` and its place in its row:

```json
[
  {
    "id": "0b9f6c1e-6f0c-4f5e-9a51-2f6f3c1d7a10",
    "text": "헷갈리",
    "translation": "to be confused (헷갈리다)",
    "etymology": "",
    "notes": "",
    "captionIdx": 4,
    "side": 0,
    "offset": 5,
    "context": "아직 좀 헷갈리기는 해"
  }
]
```

[Move Bookmarks to the New Rows](../pair-captions.md#move-bookmarks-to-the-new-rows) describes the fields for the place, and [Validate Offsets](../pair-captions.md#validate-offsets) how to check them.

Write the video's metadata with its track ids and their language codes, as [Replace or Create a Video](../server-api.md#replace-or-create-a-video) describes, here for rows built from auto-generated Korean and manual English:

```bash
jq '{youtubeId: .id, title, channelName: .channel, channelId: .channel_id, duration,
  vssId1: "a.ko", language1: "ko", vssId2: ".en", language2: "en"}' yt.json > video.json
```

Put the three files together:

```bash
jq -n --slurpfile c captions.json --slurpfile b bookmarks.json \
  '{video: input, captions: $c[], bookmarks: $b[]}' video.json > payload.json
```

Send it to the server with the token from [Log In](../server-api.md#log-in):

```bash
jq '{json: .}' payload.json | curl -s -X POST https://zamak.hiro18181.workers.dev/api/videos/importVideo \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" -d @-
```

Then ask the user to pull the video.
