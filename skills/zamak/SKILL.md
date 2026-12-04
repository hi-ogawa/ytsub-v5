---
name: zamak
description: Work on Zamak, an app for learning Korean from YouTube subtitles. Use when a Zamak AI prompt arrives, when the user asks for one of its tasks (Add bookmarks, Fill bookmarks, or Fix captions), or to read or change their Zamak videos, bookmarks, and review decks.
---

# Zamak

Zamak is an app for learning Korean from YouTube videos. It shows a video's Korean and English captions side by side, one row per line, and the user bookmarks words in the rows to study. An AI fills in each bookmark's meaning and origin, and it can also fix the captions themselves.

The app hands a task to the AI through a prompt that the user copies from the caption panel's settings menu into a chat or an agent session. The prompt names the task, carries the video's data, and links to this skill, which describes the task. So the AI has to be able to open links. Links are relative to the file they appear in, so each one resolves against the URL that file was read from.

## Tasks

Each task's reference has the steps and the result shape.

| Task                                           | What it does                                                                 | Needs                              | Result `type` |
| ---------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------- | ------------- |
| [Add bookmarks](references/add-bookmarks.md)   | Picks words from the captions and adds them as filled-in bookmarks           | Any AI chat                        | `pick-fill`   |
| [Fill bookmarks](references/fill-bookmarks.md) | Fills in the bookmarks the user made                                         | Any AI chat                        | `fill`        |
| [Fix captions](references/fix-captions.md)     | Corrects auto-generated Korean captions and aligns them to an official track | An agent with a shell and `yt-dlp` | `fix-asr`     |

Each task returns one JSON object. The user pastes it into **Import AI result** in the same settings menu, and the app reads its `type` to tell which task it belongs to.

A task can also come without its own prompt, such as "fill my bookmarks too" after Add bookmarks. Every prompt carries the same data, so one prompt serves all the tasks. Without any prompt, the data comes from the server. After Fix captions, the `captions` it returned are the rows the next task works on, and each `captionIndex` is a row's position in them. The app checks each pick against the rows it holds, so picks on those rows import once the Fix captions result is in the app too.

## Data in a Prompt

Every prompt carries the video as the app had it when the user copied the prompt, whichever task it names:

- **Video**: the YouTube ID and the title.
- **Caption Tracks**: the tracks the app sees, each with its `vssId`, language, source (manual, ASR for auto-generated, or translated), and whether it is the current `text1` or `text2`.
- **Bookmarks**: all of the user's bookmarks in the video. `captionIndex` is the row, `side` is 0 for a word in the Korean and 1 for one in the English, `offset` is where `text` starts in the row's text on that side, and `context` is that text. `translation`, `etymology`, and `notes` are missing or empty when they aren't filled in.
- **Captions**: the current rows, one per line, as `[captionIndex] m:ss | Korean | English`.

### Prompts From Older Extensions

An installed extension keeps sending the prompts of its own version until it is updated. Its tasks have other names and carry less data, but they return the same results:

| Name in the prompt | Task           | Data it carries besides the title                                                                 |
| ------------------ | -------------- | ------------------------------------------------------------------------------------------------- |
| Pick & Fill        | Add bookmarks  | The captions                                                                                      |
| Fill Bookmarks     | Fill bookmarks | The captions and only the bookmarks to fill, without their translations, etymology, and notes     |
| Fix & Align ASR    | Fix captions   | The video ID, the tracks, and all the bookmarks, without their translations, etymology, and notes |

Run the task on the data it has. Another task may need data that the prompt lacks, which can come from the server or from a prompt for that task.

## Second Look at Fills

The user may ask a fresh session for a second look at fills that another session wrote. A fill can read fluently and still be wrong, so look up each claim in `etymology` and `notes` in a dictionary such as 표준국어대사전, even one that sounds right. Typical mistakes are the Hanja of a homophone, a made-up origin, a wrong statement about which form is standard, and an ending read the wrong way. Report each fill that needs a fix with its evidence, and leave the choice of words alone.

## Read the Current Rows

The server has every video the user has pushed, and `videos/getFullSession` reads one, as [Use the Server API](references/server-api.md) describes. Each caption's `idx` is its `captionIndex`. The server's copy is the one from the user's last push, so it lacks anything the user changed in the app since then, such as a Fix captions result they imported but haven't pushed. [Share a Video With the App](references/server-api.md#share-a-video-with-the-app) describes how the two copies relate and how a push shows on the server.

## Review Decks

A deck holds spaced repetition cards, one per bookmark, and the server schedules when each card comes up for review. The app has screens for decks but none for creating cards, so the user asks an agent for those, such as "make cards for this video's bookmarks". [Manage Decks and Cards](references/server-api.md#manage-decks-and-cards) has the calls. A card needs its bookmark on the server, so the user has to push the video first.

## Links to a Moment

Two links open a video at a moment:

- The web viewer, `https://zamak.hiro18181.workers.dev/videos/<youtubeId>?t=<seconds>`, such as [8:50](https://zamak.hiro18181.workers.dev/videos/88Ige2xSrkA?t=530), opens it there with its rows. It shows only videos already pulled to that device.
- YouTube, `https://www.youtube.com/watch?v=<youtubeId>&t=<seconds>s`, works for any video. On a desktop with the Zamak extension, the caption panel comes up next to it.
