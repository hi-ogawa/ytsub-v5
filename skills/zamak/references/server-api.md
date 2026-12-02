# Use the Server API

This guide is for scripts and agents that read or change a user's videos and bookmarks on the server, such as applying an AI result without pasting it into the app. The procedures are in `src/server/routes/`.

## Call a Procedure

The API is oRPC. Each procedure is a POST to `https://zamak.hiro18181.workers.dev/api/<router>/<procedure>`, with the input wrapped in `json`. The result comes back wrapped in `json` too.

```bash
curl -s -X POST https://zamak.hiro18181.workers.dev/api/videos/getFullSession \
  -H "authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"json": {"youtubeId": "iPBMBwYAyw4"}}' | jq .json
```

List procedures such as `videos/listVideos` return `{ items, total }` and take `limit` (default 20) and `offset`.

## Log In

Call `auth/login` with `{ "username", "password" }`. The result carries a `token`, which you send as `Authorization: Bearer <token>`. A token lasts 30 days.

```bash
TOKEN=$(curl -s -X POST https://zamak.hiro18181.workers.dev/api/auth/login \
  -H "content-type: application/json" \
  -d "$(jq -n --arg u "$USERNAME" --arg p "$PASSWORD" '{json: {username: $u, password: $p}}')" \
  | jq -r .json.token)
```

The response also sets a `session` cookie with the same token, but URL-encoded. Use the token from the body, because the encoded cookie value gets a 401 as a bearer token.

## Keep a Local Copy of Videos

For analysis across videos, keep the videos you fetch in one shared place, so later sessions can reuse them instead of fetching the whole library again. Save each `getFullSession` result as `~/.local/share/zamak/videos/<youtubeId>.json`, unchanged.

A video's `editedAt` changes only when its content changes. The side that makes the edit sets it from its own clock, so an edit through this API takes the server's time. `videos/listVideos` returns it for every video. So before you read a local file, compare its `video.editedAt` with the one from `listVideos`, and fetch the video again only when they differ or the file is missing. A local video that `listVideos` no longer returns was deleted on the server.

To change a video, read it with `getFullSession` first, as the next section describes, rather than from the local copy.

## Edit a Video's Captions and Bookmarks

1. Read the video with `videos/getFullSession { youtubeId }`. It returns `{ video, captions, bookmarks }`, or `null` when the server doesn't have the video. A bookmark points at its row by `captionId`, the row's server id, and a row's position is its `idx`. The video's `vssId1` and `vssId2` name the tracks the rows were first built from, and a rewrite such as fix-asr keeps them.
2. Fix a row with `videos/updateCaption { videoId, idx, text1?, text2? }`.
3. Change bookmarks by their server `id`:
   - `bookmarks/updateBookmark { id, text?, offset?, context?, translation?, etymology?, notes? }`
   - `bookmarks/createBookmarks { bookmarks: [{ videoId, captionId, text, side, offset, ... }] }`
   - `bookmarks/deleteBookmark { id }`

Use these for small fixes, such as one misheard line and the bookmark on its word, rather than rewriting the whole video with `importVideo`. They leave every other row and bookmark untouched.

`updateCaption` doesn't move the row's bookmarks. When a fix changes a bookmarked word or shifts its position, follow it with `updateBookmark`, setting `text` and `offset` to where the word now sits and `context` to the new row text. The server rejects a `text` that isn't at `offset` in the row's `text1`, or `text2` for a side 1 bookmark, so fix the row first. It also rejects `text` and `offset` changes on a bookmark whose `captionId` is null, because its row was deleted.

A bookmark keeps its id across pushes and pulls, so an AI prompt the app copied carries the same ids as the server for bookmarks the user has pushed. Take the ids from `getFullSession` all the same, because the prompt can hold bookmarks the user hasn't pushed yet, which the server doesn't have.

## Replace or Create a Video

To replace all of a video's captions, such as after a Fix ASR pass over the whole video, call `videos/importVideo` with the whole video. It takes the same `{ video, captions, bookmarks }` shape as [`import.json`](generate-import-json.md), and it replaces all of the video's captions and bookmarks. Each bookmark also needs an `id`: the one from `getFullSession` for a bookmark the server has, so it keeps its id, and one from `crypto.randomUUID()` for a new one. When the server doesn't have the video, `importVideo` creates it, so a new video doesn't need a push from the app first.

Its `video` also needs `vssId1` and `vssId2`. For a video on the server, copy them from `getFullSession`. For a new video, take the ids of the tracks you built the rows from, as [Caption Track IDs](generate-import-json.md#caption-track-ids-vssid) describes. The app looks a track up by its exact id, so it can't match a guessed id to any of the video's tracks.

Set `language1` and `language2` to the language code at the end of each id, such as `en-US` for `.en-US`, because the app derives them that way when it saves the video.

## Create Review Cards

A deck holds spaced repetition cards, one per bookmark, and cards are created only through this API.

- `decks/listDecks { day: { start, end } }` returns each deck's `id`, `name`, and its `counts` of new, learning, and review cards for `day`, a half-open range of ISO timestamps, such as from today's 04:00 to tomorrow's 04:00 in the user's time zone. When the user has no deck yet, create one with `decks/createDeck { name }`.
- `cards/createCards { deckId, bookmarkIds }` creates a new card for each bookmark. It returns the `created` cards and the bookmark ids it `skipped` because they already have a card in the deck. Every bookmark must be on the server, so take the ids from `getFullSession`.
- `cards/listCards { deckId, limit? }` returns the deck's cards with their scheduling state and the `bookmarkId`, `videoId`, and `youtubeId` they point at. The video ids are missing when the bookmark is gone, such as after a push that dropped it.
- `cards/deleteCard { id }` deletes a card with its review history.

## Share a Video With the App

The app syncs one whole video at a time, and push and pull each replace the other side's copy. A push recreates every bookmark with the id the app gave it.

- The server holds the user's last push, not their latest local state.
- An edit through this API reaches the app only when the user pulls. Until then, a push from the app replaces it.
- A video's `editedAt` that differs from the one your edit left means a push or another edit came after it.
