---
name: zamak
description: How Zamak works, an app for learning Korean from YouTube subtitles, and how to work with its data. Use to read, create, or change the user's Zamak videos, captions, bookmarks, and review decks, or to run one of its AI tasks (Add bookmarks, Fill bookmarks, or Fix captions), with or without a prompt copied from the app.
---

# Zamak

Zamak is an app for learning Korean from YouTube videos. It shows a video's Korean and English captions side by side, one row per line, and the user bookmarks words in the rows to study. Each bookmark can carry the word's meaning, its origin, and a note, and the user can review bookmarks as spaced repetition cards.

This page describes Zamak's data, where it is kept, and the work an agent can do on it. A prompt that starts with "Zamak Task" names one of the [AI tasks](#ai-tasks). Links are relative to the file they appear in, so each one resolves against the URL that file was read from.

## Data

- **Video**: a YouTube video, known by its `youtubeId`. `vssId1` and `vssId2` are the ids of the YouTube caption tracks its rows were first built from, for `text1` and `text2`.
- **Caption**: one row of the video. `idx` is its position, `begin` and `end` are in seconds, `text1` is the Korean, and `text2` is the English.
- **Bookmark**: a word or phrase in a row. `text` is the word, `side` is 0 when it is in `text1` and 1 when it is in `text2`, `offset` is where it starts in that text, and `context` is that text. `translation`, `etymology`, and `notes` are missing or empty until they are filled in, and [Vocab Fields](references/vocab-fields.md) describes what goes in them.
- **Deck**: a set of spaced repetition cards, one per bookmark. The server schedules when each card comes up for review.

## Where the Data Is Kept

Videos, captions, and bookmarks have two copies, and decks are only on the server:

- **The app's copy** is in the user's browser, in the Chrome extension or the web viewer. The user works on this one. An agent sees it through a prompt that the user copies from the app.
- **The server's copy** is the one from the user's last push, plus any edits made through the API since then. An agent with the user's login reads a video with `videos/getFullSession`, as [Use the Server API](references/server-api.md) describes.

A push or a pull replaces the other side's whole video. So the server lacks anything the user changed in the app since the last push, and an edit on the server reaches the app only when the user pulls. [Share a Video With the App](references/server-api.md#share-a-video-with-the-app) has the details.

### Data in a Prompt

A prompt is a snapshot of the app's copy of one video, and it carries the same data whichever task it names. The video is one JSON object, and the caption tracks, bookmarks, and captions have one JSON object per line. The fields are the ones above, with two additions:

- Each bookmark has a `captionIndex`, which is the `idx` of its row.
- **Caption Tracks** lists the video's YouTube tracks that the app sees, each with its `vssId`, `language`, and `source`, which is `manual`, `asr` for auto-generated, or `translated`.

## AI Tasks

The app has no AI of its own. It hands these three tasks to one through a prompt, which the user copies from the caption panel's settings menu into a chat or an agent session. The prompt names the task, links to this page, and carries the video's data. Each task's reference has the steps and the result shape.

| Task                                           | What it does                                                                 | Needs                              | Result `type`    |
| ---------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------- | ---------------- |
| [Add bookmarks](references/add-bookmarks.md)   | Picks words from the captions and adds them as filled-in bookmarks           | Any AI chat                        | `add-bookmarks`  |
| [Fill bookmarks](references/fill-bookmarks.md) | Fills in the bookmarks the user made                                         | Any AI chat                        | `fill-bookmarks` |
| [Fix captions](references/fix-captions.md)     | Corrects auto-generated Korean captions and aligns them to an official track | An agent with a shell and `yt-dlp` | `fix-captions`   |

Each task returns one JSON object. The user pastes it into **Import AI result** in the same settings menu, and the app reads its `type` to tell which task it belongs to.

A task can also come without its own prompt, such as "fill my bookmarks too" after Add bookmarks. One prompt has the data for all the tasks, and without any prompt, the data comes from the server. After Fix captions, the `captions` it returned are the rows the next task works on, and each `captionIndex` is a row's position in them. The app checks each pick against the rows it holds, so picks on those rows import once the Fix captions result is in the app too.

### Second Look at Fills

The user may ask a fresh session for a second look at fills that another session wrote. A fill can read fluently and still be wrong, so look up each claim in `etymology` and `notes` in a dictionary such as 표준국어대사전, even one that sounds right. Typical mistakes are the Hanja of a homophone, a made-up origin, a wrong statement about which form is standard, and an ending read the wrong way. Report each fill that needs a fix with its evidence, and leave the choice of words alone.

## Work on the Server's Copy

- **Create a video** without the app: [Create a New Video](references/server-api.md#create-a-new-video) sends it to the server, with rows made from its YouTube subtitles as [Pair a Video's Captions](references/pair-captions.md) describes.
- **Fix a row or a bookmark**, such as one misheard line: [Edit a Video's Captions and Bookmarks](references/server-api.md#edit-a-videos-captions-and-bookmarks).
- **Replace all of a video's captions**: [Replace or Create a Video](references/server-api.md#replace-or-create-a-video).
- **Analyze many videos**: [Keep a Local Copy of Videos](references/server-api.md#keep-a-local-copy-of-videos).
- **Manage decks and cards**: [Manage Decks and Cards](references/server-api.md#manage-decks-and-cards). The app has screens for decks but none for creating cards, so the user asks an agent for those, such as "make cards for this video's bookmarks". A card needs its bookmark on the server, so the user has to push the video first.

## Links to a Moment

Two links open a video at a moment:

- The web viewer, `https://zamak.hiro18181.workers.dev/videos/<youtubeId>?t=<seconds>`, such as [8:50](https://zamak.hiro18181.workers.dev/videos/88Ige2xSrkA?t=530), opens it there with its rows. It shows only videos already pulled to that device.
- YouTube, `https://www.youtube.com/watch?v=<youtubeId>&t=<seconds>s`, works for any video. On a desktop with the Zamak extension, the caption panel comes up next to it.
