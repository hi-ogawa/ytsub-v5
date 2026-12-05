# Use the Server API

This guide is for scripts and agents that read or change a user's videos, bookmarks, and review decks on the server, such as applying an AI result without pasting it into the app. The procedures are in `src/server/routes/`.

## Call a Procedure

The API is oRPC. Each procedure is a POST to `https://zamak.hiro18181.workers.dev/api/<router>/<procedure>`, with the input wrapped in `json`. The result comes back wrapped in `json` too.

```bash
curl -s -X POST https://zamak.hiro18181.workers.dev/api/videos/getFullSession \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"json": {"youtubeId": "iPBMBwYAyw4"}}' | jq .json
```

List procedures such as `videos/listVideos` return `{ items, total }` and take `limit` (default 20) and `offset`.

## Log In

Call `auth/login` with `{ "username", "password" }`. The result carries a `token`, which later calls send as `Authorization: Bearer <token>`. A token lasts 30 days.

```bash
TOKEN=$(curl -s -X POST https://zamak.hiro18181.workers.dev/api/auth/login \
  -H "content-type: application/json" \
  -d "$(jq -n --arg u "$USERNAME" --arg p "$PASSWORD" '{json: {username: $u, password: $p}}')" \
  | jq -r .json.token)
```

The response also sets a `session` cookie with the same token, but URL-encoded. Use the token from the body, because the encoded cookie value gets a 401 as a bearer token.

## Keep a Local Copy of Videos

For analysis across videos, keep the fetched videos in one shared place, so later sessions can reuse them instead of fetching the whole library again. Save each `getFullSession` result as `~/.local/share/zamak/videos/<youtubeId>.json`, unchanged.

A video's `editedAt` changes only when its content changes. The side that makes the edit sets it from its own clock, so an edit through this API takes the server's time. `videos/listVideos` returns it for every video. So before reading a local file, compare its `video.editedAt` with the one from `listVideos`, and fetch the video again only when they differ or the file is missing. A local video that `listVideos` no longer returns was deleted on the server.

To change a video, read it with `getFullSession` first, as the next section describes, rather than from the local copy.

## Edit a Video's Captions and Bookmarks

1. Read the video with `videos/getFullSession { youtubeId }`. It returns `{ video, captions, bookmarks }`, or `null` when the server doesn't have the video. `video.id` is the `videoId` that other calls take. A bookmark points at its row by `captionId`, which is the row's `id`, and a row's position is its `idx`. The video's `vssId1` and `vssId2` name the tracks the rows were first built from, and a rewrite such as Fix captions keeps them.
2. Fix a row with `videos/updateCaption { videoId, idx, text1?, text2? }`.
3. Change bookmarks by `id`:
   - `bookmarks/updateBookmark { id, text?, offset?, context?, translation?, etymology?, notes? }`
   - `bookmarks/createBookmarks { bookmarks: [{ videoId, captionId, text, side, offset, ... }] }`
   - `bookmarks/deleteBookmark { id }`

Use these for small fixes, such as one misheard line and the bookmark on its word, rather than rewriting the whole video with `importVideo`. They leave every other row and bookmark untouched.

`updateCaption` doesn't move the row's bookmarks. When a fix changes a bookmarked word or shifts its position, follow it with `updateBookmark`, setting `text` and `offset` to where the word now sits and `context` to the new row text. The server rejects a `text` that isn't at `offset` in the row's `text1`, or `text2` for a side 1 bookmark, so fix the row first. It also rejects `text` and `offset` changes on a bookmark whose `captionId` is null, because its row was deleted.

## Replace or Create a Video

To replace all of a video's captions, such as after a Fix captions pass over the whole video, call `videos/importVideo` with the whole video, as `{ video, captions, bookmarks }`. The video ends up with exactly the captions and bookmarks in the call:

- To keep a bookmark, send it with its current `id`.
- To add one, send it with a new `id` from `crypto.randomUUID()`.
- A bookmark left out is deleted.

When the server doesn't have the video, `importVideo` creates it, so a new video doesn't need a push from the app first. [Create a New Video](#create-a-new-video) has the steps.

Its `video` also needs `vssId1` and `vssId2`. For a video on the server, copy them from `getFullSession`. For a new video, take the ids of the tracks the rows were built from, as [Caption Track IDs](#caption-track-ids-vssid) describes. The app looks a track up by its exact id, so it can't match a guessed id to any of the video's tracks.

Set `language1` and `language2` to the language code in each id, because the app derives them that way when it saves the video. The code is the part after `.t.` for a translated track, such as `en` for `a.ko.t.en`. Otherwise it is the part after the first dot, such as `en-US` for `.en-US` and `ko` for `.ko.FmoQciUtYSc`, where the last part identifies the track's own name.

### Caption Track IDs (vssId)

A `vssId` names a YouTube caption track, and a video's `vssId1` and `vssId2` name the tracks its rows were built from.

yt-dlp doesn't print these ids, but `yt.json` from [Fetch the Video Once](pair-captions.md#fetch-the-video-once) has each track's URL. The URL carries most of the parts an id is made from: `kind=asr` adds the `a.` prefix, `lang` is the language code, and `tlang` marks a machine translation of that track into another language.

A track can also have its own name, which its URL has as `name`. The id of such a track ends with an id for the name, which appears only in the track's yt-dlp code, after the language code.

| yt-dlp code      | URL parameters              | vssId             |
| ---------------- | --------------------------- | ----------------- |
| `en`             | `lang=en`                   | `.en`             |
| `ko-FmoQciUtYSc` | `lang=ko&name=jamake`       | `.ko.FmoQciUtYSc` |
| `ko`             | `kind=asr&lang=ko`          | `a.ko`            |
| `en`             | `kind=asr&lang=ko&tlang=en` | `a.ko.t.en`       |

This prints each track's yt-dlp code next to its vssId:

```bash
jq -r '
  def param($k): (capture("[?&]\($k)=(?<v>[^&]*)").v) // null;
  [.subtitles, .automatic_captions][] | to_entries[] | .key as $key | .value[]
  | select(.ext == "json3") | .url | param("lang") as $lang
  | (if param("kind") == "asr" then "a." else "." end) + $lang
    + (if param("name") then "." + ($key | ltrimstr("\($lang)-")) else "" end)
    + (if param("tlang") then ".t.\(param("tlang"))" else "" end)
  | "\($key)\t\(.)"' yt.json | grep -E "^(ko|en)"
```

For a Korean video with manual English subtitles, the output includes:

```
en	.en
en	a.ko.t.en
ko	a.ko
ko	a.en.t.ko
ko-orig	a.ko
```

A yt-dlp code can stand for several tracks. Here `ko` covers the Korean ASR track and the translation of the English track into Korean, so take the id from this output rather than guessing it from the code.

### Create a New Video

Make the rows as [Pair a Video's Captions](pair-captions.md) describes. It leaves `yt.json` and `captions.json` in the scratch directory.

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

[Move Bookmarks to the New Rows](pair-captions.md#move-bookmarks-to-the-new-rows) describes the fields for the place, and [Validate Offsets](pair-captions.md#validate-offsets) how to check them.

Write the video's metadata with its track ids and their language codes, here for rows built from auto-generated Korean and manual English:

```bash
jq '{youtubeId: .id, title, channelName: .channel, channelId: .channel_id, duration,
  vssId1: "a.ko", language1: "ko", vssId2: ".en", language2: "en"}' yt.json > video.json
```

Put the three files together:

```bash
jq -n --slurpfile c captions.json --slurpfile b bookmarks.json \
  '{video: input, captions: $c[], bookmarks: $b[]}' video.json > payload.json
```

Send the result to the server:

```bash
jq '{json: .}' payload.json | curl -s -X POST https://zamak.hiro18181.workers.dev/api/videos/importVideo \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" -d @-
```

## Manage Decks and Cards

A deck holds spaced repetition cards, one per bookmark.

Decks:

- `decks/listDecks { dayRange: { start, end } }` returns each deck's `id`, `name`, and its `counts` of new, learning, and review cards left for `dayRange`, a pair of ISO timestamps that covers the user's today, from 04:00 to 04:00 the next day in their time zone, such as `{ "start": "2026-01-14T19:00:00.000Z", "end": "2026-01-15T19:00:00.000Z" }` for January 15 in Seoul.
- `decks/createDeck { name }` creates a deck with the default options.
- `decks/getDeck { id, dayRange }` returns the deck's `name`, `options`, and `counts`, where `dayRange` and `counts` are the same as in `listDecks`.
- `decks/updateDeck { id, name?, options? }` renames the deck or changes the options it is given, and keeps the rest.
- `decks/deleteDeck { id }` deletes the deck with its cards and their review history, which can't be restored.

| Option             | Default         | What it sets                                                                                    |
| ------------------ | --------------- | ----------------------------------------------------------------------------------------------- |
| `newPerDay`        | `20`            | The most new cards in a day                                                                     |
| `reviewsPerDay`    | `200`           | The most reviews in a day                                                                       |
| `learningSteps`    | `["1m", "10m"]` | The waits before a new card comes back, in minutes (`m`), hours (`h`), or days (`d`)            |
| `relearningSteps`  | `["10m"]`       | The same for a card the user forgot                                                             |
| `desiredRetention` | `0.9`           | The chance of remembering a card when it comes due, from 0.7 to 0.99. Higher means more reviews |

Cards:

- `cards/createCards { deckId, bookmarkIds }` creates a new card for each bookmark. It returns the `created` cards and the bookmark ids it `skipped` because they already have a card in the deck. Every bookmark must be on the server, so take the ids from `getFullSession`.
- `cards/importCards { deckId, dayStart, items: [{ bookmarkId, reviews: [{ rating, reviewedAt }] }] }` creates cards with a review history from elsewhere, such as Anki. Each `rating` is 1 to 4 for Again, Hard, Good, and Easy, and `reviewedAt` is an ISO timestamp. `dayStart` is an ISO timestamp of when the user's current day started, such as `2026-01-14T19:00:00.000Z` for 04:00 on January 15 in Seoul. The server counts the days between reviews from it. The server replays each item's reviews in time order with the deck's options, so the card ends up with the state and due date the app would have given it, and saves each review to the card's history. An item with no reviews becomes a new card, and new cards come up in the order of `items`. Bookmarks and the result work as in `createCards`. The import is saved all at once or not at all, and a few hundred cards with a thousand reviews fit in one call.
- `cards/listCards { deckId, limit? }` returns the deck's cards, oldest first and 100 by default, with their scheduling state and the `bookmarkId`, `videoId`, and `youtubeId` they point at. The video ids are `null` when the bookmark is gone, such as after a push that dropped it.
- `cards/deleteCard { id }` deletes a card with its review history.

## Sync With the App

The app syncs one whole video at a time, and push and pull each replace the other side's copy.

- The server holds the user's last push, not their latest local state.
- An edit through this API reaches the app only when the user pulls. Until then, a push from the app replaces it.
- A video's `editedAt` changes with every edit, so a value that differs from the one after an API edit means a push or another edit came later.
