# Use the Server API

This guide is for scripts and agents that read or change a user's videos, bookmarks, and decks on the server, such as applying an AI result without pasting it into the app. The procedures are in `src/server/routes/`.

## Call a Procedure

The API is oRPC. Each procedure is a POST to `https://zamak.hiro18181.workers.dev/api/<router>/<procedure>`, with the input wrapped in `json`. The result comes back wrapped in `json` too.

```bash
curl -s -X POST https://zamak.hiro18181.workers.dev/api/videos/getFullSession \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"json": {"youtubeId": "iPBMBwYAyw4"}}' | jq .json
```

Cloudflare rejects Python `urllib`'s default `User-Agent` with 403 (error 1010), so Python scripts need to set a custom `User-Agent` header.

`videos/listVideos` and `bookmarks/listBookmarks` return `{ items, total }` and take `limit` (default 20) and `offset`. `videos/listVideos` leaves out archived videos unless it takes `includeArchived: true`, as [Archive a Video](#archive-a-video) describes.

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
3. Change bookmarks by `id`:
   - `bookmarks/updateBookmark { id, text?, offset?, context?, translation?, etymology?, notes? }`
   - `bookmarks/createBookmarks { bookmarks: [{ videoId, captionId, text, side, offset, ... }] }`
   - `bookmarks/deleteBookmark { id }`

Use these for small fixes, such as one misheard line and the bookmark on its word, rather than rewriting the whole video with `importVideo`. They leave every other row and bookmark untouched.

`updateCaption` doesn't move the row's bookmarks. When a fix changes a bookmarked word or shifts its position, follow it with `updateBookmark`, setting `text` and `offset` to where the word now sits and `context` to the new row text. The server rejects a `text` that isn't at `offset` in the row's `text1`, or `text2` for a side 1 bookmark, so fix the row first. It also rejects `text` and `offset` changes on a bookmark whose `captionId` is null, because its row was deleted.

`createBookmarks` makes an `id` for an entry without one and returns `{ inserted }`. Unlike `updateBookmark`, it doesn't check `text` against `offset`, so check each entry first, as [Validate Offsets](pair-captions.md#validate-offsets) describes.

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

A user archives a video to set it aside, such as one with bookmarks that will never be studied.

- `videos/setArchived { id, archived }` sets or clears the flag and returns `{ archivedAt }`. It rejects a video the server doesn't have with `NOT_FOUND`.
- Archiving isn't a content edit, so it leaves `editedAt` alone, and `importVideo` keeps the flag.
- `videos/listVideos` and `decks/listVideos` leave archived videos out unless they take `includeArchived: true`. `videos/listVideos` returns each video's `archivedAt`, which is `null` for a video that isn't archived.

## Manage Decks and Cards

A deck holds spaced repetition cards, one per bookmark.

Decks:

- `decks/listDecks { dayRange: { start, end } }` returns `{ items }` with each deck's `id`, `name`, and its `counts` of new, learning, and review cards left for `dayRange`, a pair of ISO timestamps that covers the user's today, from 04:00 to 04:00 the next day in their time zone, such as `{ "start": "2026-01-14T19:00:00.000Z", "end": "2026-01-15T19:00:00.000Z" }` for January 15 in Seoul.
- `decks/createDeck { name }` creates a deck with the default options.
- `decks/getDeck { id, dayRange }` returns the deck's `name`, `options`, and `counts`, where `dayRange` and `counts` are the same as in `listDecks`.
- `decks/listVideos { deckId, includeArchived? }` returns `{ items }` with every video that has at least one bookmark and isn't archived, all at once and most recently edited first, with its `videoId`, `youtubeId`, `title`, `bookmarkCount`, and `cardCount`, the number of its bookmarks that have a card in the deck. A video with fewer cards than bookmarks has bookmarks to add, which `cards/createCards` with all of the video's bookmark ids does.
- `decks/listReviewLogs { deckId, since?, cursor?, limit? }` returns `{ items, nextCursor? }` with the deck's review history, oldest first and 500 by default (up to 1000). Each log has its `id`, the `cardId` it reviewed, its `rating` from 1 to 4, and `reviewedAt`. `frontMs` and `backMs` are the milliseconds the study page showed the card's front and back while the page was visible, and they are `null` for reviews it didn't time, such as reviews before timing existed, imported histories, and ratings through the API. The card's scheduling state before the review is in `state`, `due`, `stability`, `difficulty`, `scheduledDays`, `learningStep`, and `lastReview`, and the review left it in `stateAfter`, `dueAfter`, `stabilityAfter`, and `difficultyAfter`. Logs are ordered by `reviewedAt`, then `id`. `since` is an ISO timestamp that limits the list to reviews from then on, so a local copy fetches only the reviews after its last one. A log carries no word, so join it on `cardId` with the cards from `cards/listCards`, which carry the `bookmarkId`. Deleting a card deletes its logs, so every log's card is in that list.
- `decks/updateDeck { id, name?, options? }` renames the deck or changes the options it is given, and keeps the rest.
- `decks/deleteDeck { id }` deletes the deck with its cards and their review history, which can't be restored.

| Option             | Default         | What it sets                                                                                        |
| ------------------ | --------------- | --------------------------------------------------------------------------------------------------- |
| `newPerDay`        | `20`            | The most new cards in a day                                                                         |
| `reviewsPerDay`    | `200`           | The most reviews in a day                                                                           |
| `learningSteps`    | `["1m", "10m"]` | The waits before a new card comes back, in minutes (`m`), hours (`h`), or days (`d`)                |
| `relearningSteps`  | `["10m"]`       | The same for a card the user forgot                                                                 |
| `desiredRetention` | `0.9`           | The chance of remembering a card when it comes due, from 0.7 to 0.99. Higher means more reviews     |
| `reviewCardOrder`  | `"due"`         | `"due"` keeps the reviews in due order, and `"dueDayRandom"` shuffles the ones due on the same day  |
| `newCardOrder`     | `"added"`       | `"added"` introduces new cards in the order they were added, and `"random"` in a fixed random order |

`decks/listReviewLogs` and `cards/listCards` page with a cursor. A result has a `nextCursor` when more items follow, which is the last item's sort key, and passing it back as `cursor` with the same other arguments returns the next page. The last page has no `nextCursor`.

Cards:

- `cards/createCards { deckId, bookmarkIds }` creates a new card for each bookmark. It returns the `created` cards and the bookmark ids it `skipped` because they already have a card in the deck. Every bookmark must be on the server, so take the ids from `getFullSession`.
- `cards/importCards { deckId, dayStart, items: [{ bookmarkId, reviews: [{ rating, reviewedAt }] }] }` creates cards with a review history from elsewhere, such as Anki. Each `rating` is 1 to 4 for Again, Hard, Good, and Easy, and `reviewedAt` is an ISO timestamp. `dayStart` is an ISO timestamp of when the user's current day started, such as `2026-01-14T19:00:00.000Z` for 04:00 on January 15 in Seoul. The server counts the days between reviews from it. The server replays each item's reviews in time order with the deck's options, so the card ends up with the state and due date the app would have given it, and saves each review to the card's history. An item with no reviews becomes a new card, and with the `"added"` order, new cards come up in the order of `items`. Bookmarks and the result work as in `createCards`. The import is saved all at once or not at all, and a few hundred cards with a thousand reviews fit in one call.
- `cards/listCards { deckId, cursor?, limit? }` returns `{ items, nextCursor? }` with the deck's cards, oldest first and 100 by default (up to 1000), with their scheduling state and the `bookmarkId`, `videoId`, and `youtubeId` they point at. Cards whose bookmark is gone, such as after a push that dropped it, aren't listed.
- `cards/deleteCard { id }` deletes a card with its review history.

## Sync With the App

The app syncs one whole video at a time, and push and pull each replace the other side's copy.

- The server holds the user's last push, not their latest local state.
- An edit through this API reaches the app only when the user pulls. Until then, a push from the app replaces it.
- A video's `editedAt` changes with every edit, so a value that differs from the one after an API edit means a push or another edit came later.
