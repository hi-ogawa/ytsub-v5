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

The server changes a video's `editedAt` only when its content changes, and `videos/listVideos` returns it for every video. So before you read a local file, compare its `video.editedAt` with the one from `listVideos`, and fetch the video again only when they differ or the file is missing. A local video that `listVideos` no longer returns was deleted on the server.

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

Take the ids from `getFullSession`, not from an AI prompt the app copied. The app's ids are local, and the server recreates its bookmarks under new ids on every push, so the two rarely match. Match the AI result to the server's bookmarks by `text` and row instead.

## Replace or Create a Video

To replace all of a video's captions, such as after a Fix ASR pass over the whole video, call `videos/importVideo` with the whole video. It takes the same `{ video, captions, bookmarks }` shape as [`import.json`](generate-import-json.md), and it replaces all of the video's captions and bookmarks. When the server doesn't have the video, `importVideo` creates it, so a new video doesn't need a push from the app first.

Its `video` also needs `vssId1` and `vssId2`. For a video on the server, copy them from `getFullSession`. For a new video, take the ids of the tracks you built the rows from, as [Caption Track IDs](generate-import-json.md#caption-track-ids-vssid) describes. The app looks a track up by its exact id, so it can't match a guessed id to any of the video's tracks.

Set `language1` and `language2` to the language code at the end of each id, such as `en-US` for `.en-US`, because the app derives them that way when it saves the video.

## Sync With the App

The app keeps sessions in the browser and syncs them with the server one whole video at a time. Push and pull each replace the other side's copy. A push replaces the server's captions and bookmarks with the local session, and a pull replaces the local session with the server's copy. So the server holds what the user last pushed, plus any edits made through this API since then.

A push recreates every bookmark under a new id, and it carries the local edit time over as the video's `editedAt`. So bookmark ids that differ from an earlier `getFullSession`, or a changed `editedAt`, show that the user pushed since that read. An edit through this API changes `editedAt` too, to the server's time.

After an edit through this API, the app sees that the server's copy changed. When the user has no local changes since their last sync, the video needs a pull, which brings the edit into the app. When they do, it's a conflict, and the user keeps one copy by pushing or pulling. A push replaces the API edit with their local copy, and a pull replaces local changes that never reached the server. Either is a normal outcome, and a later `getFullSession` shows which one happened. New bookmark ids mean a push replaced the edit, and the same ids with the edit in place mean the server's copy stands.
