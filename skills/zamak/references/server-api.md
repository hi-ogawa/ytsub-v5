# Use the Server API

This guide is for scripts and agents that read or change a user's videos, bookmarks, and decks on the server, such as applying an AI result without pasting it into the app. It covers how calls work and the common tasks, and [the reference](#look-up-a-procedure) lists every procedure.

## Call a Procedure

The API is oRPC. Each procedure is a POST to `https://zamak.hiro18181.workers.dev/api/<router>/<procedure>`, with the input wrapped in `json`. The result comes back wrapped in `json` too.

```bash
curl -s -X POST https://zamak.hiro18181.workers.dev/api/videos/getFullSession \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"json": {"youtubeId": "iPBMBwYAyw4"}}' | jq .json
```

Cloudflare rejects Python `urllib`'s default `User-Agent` with 403 (error 1010), so Python scripts need to set a custom `User-Agent` header.

Lists come in pages. `videos/listVideos` and `bookmarks/listBookmarks` return `{ items, total }` and take `limit` and `offset`. `decks/listReviewLogs` and `cards/listCards` page with a cursor. A result has a `nextCursor` when more items follow, which is the last item's sort key, and passing it back as `cursor` with the same other arguments returns the next page. The last page has no `nextCursor`.

## Look Up a Procedure

The server serves a reference of every procedure as Markdown, with its input as a TypeScript type and what it does and returns. It comes from the running server's code, so it always matches what is deployed, and it needs no sign-in:

```bash
curl -s https://zamak.hiro18181.workers.dev/api/_reference
```

The procedures are in `src/server/routes/`, where each one's description sits next to its input schema.

## Log In

Call `auth/login` with the user's username and password, here `$USERNAME` and `$PASSWORD`. The result carries a `token`, which later calls send as `Authorization: Bearer <token>`. A token lasts 30 days.

```bash
TOKEN=$(curl -s -X POST https://zamak.hiro18181.workers.dev/api/auth/login \
  -H "content-type: application/json" \
  -d "$(jq -n --arg u "$USERNAME" --arg p "$PASSWORD" '{json: {username: $u, password: $p}}')" \
  | jq -r .json.token)
```

The response also sets a `session` cookie with the same token, but URL-encoded. Use the token from the body, because the encoded cookie value gets a 401 as a bearer token.

## Keep a Local Copy of Videos

For analysis across videos, keep the fetched videos in one shared place, so later sessions can reuse them instead of fetching the whole library again. Save each `getFullSession` result as `~/.local/share/zamak/videos/<youtubeId>.json`, unchanged.

A video's `editedAt` changes only when its content changes. The side that makes the edit sets it from its own clock, so an edit through this API takes the server's time. `videos/listVideos` returns it for each video it lists. So before reading a local file, compare its `video.editedAt` with the one from `listVideos`, and fetch the video again only when they differ or the file is missing. A local video that the list no longer returns was deleted or archived on the server. Either way the user has set it aside, so its file can be dropped, and the server still has an archived video if it is unarchived later. Work that needs archived videos lists them with `includeArchived: true`.

To change a video, read it with `getFullSession` first, as the next section describes, rather than from the local copy.

## Edit a Video's Captions and Bookmarks

1. Read the video with `videos/getFullSession { youtubeId }`. It returns `{ video, captions, bookmarks }`, or `null` when the server doesn't have the video. `video.id` is the `videoId` that other calls take. A bookmark points at its row by `captionId`, which is the row's `id`, and a row's position is its `idx`. The video's `vssId1` and `vssId2` name the tracks the rows were first built from, and a rewrite such as Fix captions keeps them.
2. Fix a row with `videos/updateCaption { videoId, idx, text1?, text2? }`.
3. Change bookmarks by `id` with `bookmarks/updateBookmark`, `bookmarks/createBookmarks`, and `bookmarks/deleteBookmark`.

Use these for small fixes, such as one misheard line and the bookmark on its word, rather than rewriting the whole video with `importVideo`. They leave every other row and bookmark untouched.

`updateCaption` doesn't move the row's bookmarks. When a fix changes a bookmarked word or shifts its position, follow it with `updateBookmark`, setting `text` and `offset` to where the word now sits and `context` to the new row text. `updateBookmark` checks the new `text` against the row, so fix the row first.

`createBookmarks` doesn't check `text` against `offset`, so check each entry first, as [Validate Offsets](pair-captions.md#validate-offsets) describes.

## Replace or Create a Video

To replace all of a video's captions, such as after a Fix captions pass over the whole video, call `videos/importVideo` with the whole video, in the `VideoData` shape that [Read and Write Data](../SKILL.md#read-and-write-data) shows. The video ends up with exactly the captions and bookmarks in the call:

- To keep a bookmark, send it with its current `id`.
- To add one, send it with a new `id` from `crypto.randomUUID()`.
- A bookmark left out is deleted.

When the server doesn't have the video, `importVideo` creates it, so a new video doesn't need a push from the app first. [Create a video](tasks/create-video.md) has the steps.

Its `video` also needs `vssId1` and `vssId2`. For a video on the server, copy them from `getFullSession`. For a new video, take the ids of the tracks the rows were built from, as [Caption Track IDs](#caption-track-ids-vssid) describes. The app looks a track up by its exact id, so it can't match a guessed id to any of the video's tracks.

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

## Archive a Video

A user archives a video to set it aside, such as one with bookmarks that will never be studied. `videos/setArchived` sets or clears the flag. `videos/listVideos` and `decks/listVideos` leave archived videos out unless they take `includeArchived: true`, so work across all of the user's videos passes it.

## Manage Decks and Cards

A deck holds spaced repetition cards, one per bookmark. A card needs its bookmark on the server, so take bookmark ids from `getFullSession`.

To make cards for a video's bookmarks, call `cards/createCards` with the deck's id from `decks/listDecks` and all of the video's bookmark ids. It skips the bookmarks that already have a card, so the same call works again after the user adds bookmarks. `decks/listVideos` shows which videos have bookmarks without cards. To bring in cards with their history from elsewhere, such as Anki, use `cards/importCards`, which fits a few hundred cards with a thousand reviews in one call.

A deck's options set how it schedules cards. `decks/createDeck` gives a new deck these defaults, and `decks/updateDeck` changes them:

| Option             | Default         | What it sets                                                                                        |
| ------------------ | --------------- | --------------------------------------------------------------------------------------------------- |
| `newPerDay`        | `20`            | The most new cards in a day                                                                         |
| `reviewsPerDay`    | `200`           | The most reviews in a day                                                                           |
| `learningSteps`    | `["1m", "10m"]` | The waits before a new card comes back, in minutes (`m`), hours (`h`), or days (`d`)                |
| `relearningSteps`  | `["10m"]`       | The same for a card the user forgot                                                                 |
| `desiredRetention` | `0.9`           | The chance of remembering a card when it comes due, from 0.7 to 0.99. Higher means more reviews     |
| `reviewCardOrder`  | `"due"`         | `"due"` keeps the reviews in due order, and `"dueDayRandom"` shuffles the ones due on the same day  |
| `newCardOrder`     | `"added"`       | `"added"` introduces new cards in the order they were added, and `"random"` in a fixed random order |

## Sync With the App

The app syncs one whole video at a time, and push and pull each replace the other side's copy.

- The server holds the user's last push, not their latest local state.
- An edit through this API reaches the app only when the user pulls. Until then, a push from the app replaces it.
- A video's `editedAt` changes with every edit, so a value that differs from the one after an API edit means a push or another edit came later.
