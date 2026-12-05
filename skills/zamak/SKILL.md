---
name: zamak
description: How Zamak works, an app for learning Korean from YouTube subtitles, and how to work with its data. Use to read, create, or change the user's Zamak videos, captions, bookmarks, and review decks, or to run one of its AI tasks (Add bookmarks, Fill bookmarks, or Fix captions), with or without a prompt copied from the app.
---

# Zamak

Zamak is an app for learning Korean from YouTube videos. It shows a video's Korean and English captions side by side, one row per line, and the user bookmarks words in the rows to study. Each bookmark can carry the word's meaning, its origin, and a note, and the user can review bookmarks as spaced repetition cards.

The user works in the Chrome extension or the web viewer, and a server keeps a copy of the videos they push to it. An agent gets the data from a prompt that the user copies from the app, or from the server. Tasks that run from start to finish have their own pages in `references/tasks/`, and a prompt names one of three of them: [Add bookmarks](references/tasks/add-bookmarks.md), [Fill bookmarks](references/tasks/fill-bookmarks.md), or [Fix captions](references/tasks/fix-captions.md).

Links are relative to the file they appear in, so each one resolves against the URL that file was read from.

## Videos and Captions

A video is known by its `youtubeId`. Its captions are rows, which pair a Korean line with the English that means the same:

- `idx`: the row's position in the video
- `begin`, `end`: its time in seconds
- `text1`, `text2`: the Korean and the English

The video's `vssId1` and `vssId2` are the ids of the YouTube caption tracks that `text1` and `text2` were first built from.

Work on videos and captions:

- **[Fix captions](references/tasks/fix-captions.md)** corrects auto-generated Korean for a whole video and aligns it to an official track. It needs an agent with a shell and `yt-dlp`.
- **Fix a row**, such as one misheard line: [Edit a Video's Captions and Bookmarks](references/server-api.md#edit-a-videos-captions-and-bookmarks) changes it on the server and leaves the other rows alone.
- **[Create a video](references/tasks/create-video.md)** makes the rows from its YouTube subtitles, as [Pair a Video's Captions](references/pair-captions.md) describes, and sends it to the server without the app.
- **Analyze many videos**: [Keep a Local Copy of Videos](references/server-api.md#keep-a-local-copy-of-videos) avoids fetching them again.

### Link to a Time in a Video

Two links open a video at a given time:

- The web viewer, `https://zamak.hiro18181.workers.dev/videos/<youtubeId>?t=<seconds>`, such as [8:50](https://zamak.hiro18181.workers.dev/videos/88Ige2xSrkA?t=530), opens it there with its rows. It shows only videos already pulled to that device.
- YouTube, `https://www.youtube.com/watch?v=<youtubeId>&t=<seconds>s`, works for any video. On a desktop with the Zamak extension, the caption panel comes up next to it.

## Bookmarks

A bookmark is a word or phrase in a row:

- `text`: the word as the row has it
- `side`: 0 when it is in `text1` and 1 when it is in `text2`
- `offset`: where it starts in that text
- `context`: that whole text
- `translation`, `etymology`, `notes`: missing or empty until they are filled in, as [Vocab Fields](references/vocab-fields.md) describes

Work on bookmarks:

- **[Add bookmarks](references/tasks/add-bookmarks.md)** picks words from the captions and fills them in.
- **[Fill bookmarks](references/tasks/fill-bookmarks.md)** fills in the ones the user made.
- **Change or delete a bookmark**: [Edit a Video's Captions and Bookmarks](references/server-api.md#edit-a-videos-captions-and-bookmarks) does it on the server.

### Check Filled Bookmarks

The user may ask a fresh session to check bookmarks that another session filled in. A filled-in bookmark can read fluently and still be wrong, so look up each claim in `etymology` and `notes` in a dictionary such as 표준국어대사전, even one that sounds right. Typical mistakes are the Hanja of a homophone, a made-up origin, a wrong statement about which form is standard, and an ending read the wrong way. Report each bookmark that needs a fix with its evidence, and leave the choice of words alone.

## Decks and Cards

A deck holds spaced repetition cards, one per bookmark, and the server schedules when each card comes up for review. Decks are only on the server.

The app has screens for decks but none for creating cards, so the user asks an agent for those, such as "make cards for this video's bookmarks". [Manage Decks and Cards](references/server-api.md#manage-decks-and-cards) has the calls. A card needs its bookmark on the server, so the user has to push the video first.

## Read and Write Data

Zamak is local-first. The user works on a copy of each video in their browser, and the server only syncs it. The user pushes a video to the server or pulls it back, and each replaces the whole video on the other side.

### Through a Prompt

The user copies a prompt from the caption panel's settings menu into a chat or an agent session. It carries one video as it is in the browser at that moment, with the same data whichever task it names. The data is the video as **Export video data** writes it, in the shape of the server's `importVideo`. The video is one JSON object, and each other section has one JSON object per line:

- **Video**: `youtubeId`, `title`, the channel, the `duration`, and the tracks `vssId1` and `vssId2` with their language codes.
- **Caption Tracks**: the video's YouTube tracks that the app sees, each with its `vssId`, `language`, and `source`, which is `manual`, `asr` for auto-generated, or `translated`.
- **Bookmarks**: all of the user's bookmarks in the video, with the fields above, an `id`, and a `captionIdx`, which is the `idx` of the bookmark's row.
- **Captions**: the current rows, with the fields above.

Each task returns a change: one JSON object with `bookmarks`, and `captions` when the rows change, in the same shapes. It names only what changed:

- A bookmark with an `id` changes only the fields it gives.
- A bookmark without an `id` is new. With its `captionIdx` and `text`, the app finds where it starts in the row.
- `captions` replaces all the rows, in order. A `video` with `vssId1` and `vssId2` can come with it, naming the tracks the new rows were built from.
- A bookmark left out stays as it is.

The user pastes it into **Import video data** in the same menu, and the app applies it to the video in the browser. The app checks each bookmark against its row first, and it rejects the whole change when an existing bookmark doesn't fit.

A whole video, as **Export video data** writes it, is a change that names everything, so an agent with a shell can change an exported file with a script and return the whole file. The app ignores the fields a change doesn't use, and rejects the file when its `youtubeId` is another video's. Importing never deletes a bookmark. The same whole file also works as the input of `importVideo`, which does replace the server's bookmarks.

### Through the Server

With the user's login, an agent reads a video with `videos/getFullSession` and writes changes back, as [Use the Server API](references/server-api.md) describes. A bookmark there points at its row by `captionId`, the row's server id, and that row's `idx` is the bookmark's `captionIdx`.

The three tasks can run on the server's data when the user asks for one without a prompt. Each task's page then describes how to write its result back to the server, unless the user asks for the JSON to import instead.

The server has the video as the user last pushed it, plus any edits made through the API since then. It lacks newer changes in the browser, such as bookmarks the user just made or a Fix captions result they imported, and the server can't tell whether such changes exist. So before working on a video, ask the user to push it unless they say the server is current. After an edit on the server, ask them to pull, because a push would replace it. [Sync With the App](references/server-api.md#sync-with-the-app) has the details.
