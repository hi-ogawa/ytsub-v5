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

A card's front shows the bookmark's text as the row has it, and its back plays the row's line on repeat with the rows around it, and shows translation, etymology, and notes.

The app has screens for decks but none for creating cards, so the user asks an agent for those, such as "make cards for this video's bookmarks". [Manage Decks and Cards](references/server-api.md#manage-decks-and-cards) has the calls. A card needs its bookmark on the server, so the user has to push the video first.

## Read and Write Data

Zamak is local-first. The user works on a copy of each video in their browser, and the server only syncs it. The user pushes a video to the server or pulls it back, and each replaces the whole video on the other side.

A video's data has one shape, which **Export video data** writes, a prompt carries, and the server's `videos/importVideo` takes:

```ts
type VideoData = {
  video: {
    youtubeId: string;
    title: string;
    channelName: string;
    channelId: string;
    duration: number;
    vssId1: string; // the tracks text1 and text2 were built from
    vssId2: string;
  };
  captions: {
    idx: number;
    begin: number;
    end: number;
    text1: string;
    text2: string;
  }[];
  bookmarks: {
    id: string;
    captionIdx: number; // the idx of the bookmark's row
    text: string;
    side: number; // 0 for text1, 1 for text2
    offset: number; // where text starts in the row
    context: string;
    translation: string;
    etymology: string;
    notes: string;
  }[];
};
```

A change gives the lists that change. Each list it gives replaces the old one, and a list it leaves out stays. **Import video data** takes one, and each task returns one:

```ts
type VideoChange = {
  video?: { youtubeId?: string; vssId1: string; vssId2: string }; // only with captions
  captions?: { begin: number; end: number; text1: string; text2: string }[]; // replaces all the rows, in order
  bookmarks?: {
    id?: string; // changes only the fields given, so { id } keeps it as it is; without it, the bookmark is new
    captionIdx?: number; // needed with text for a new bookmark
    text?: string;
    side?: number; // 0 when left out
    offset?: number; // found from text when left out
    translation?: string;
    etymology?: string;
    notes?: string;
  }[]; // every bookmark to keep, so a bookmark left out is deleted
};
```

A new bookmark at the place of an existing one is that bookmark, so repeating a pick keeps its `id`. The app checks each bookmark against its row and rejects the whole change when an existing bookmark isn't where its `text` and `offset` say, or when an `id` isn't the video's. New `captions` need `bookmarks`, to place each bookmark on the new rows. A whole exported video is a change that gives every list, so an agent with a shell can edit one with a script and return it whole, the same way as with `importVideo`. A file whose `youtubeId` belongs to another video is rejected.

### Through a Prompt

The user copies or downloads a prompt from the caption panel's settings menu and gives it to a chat or an agent session. The user pastes the change it returns into **Import video data** in the same menu, or loads it from a file with the upload button beside it. The change can be bare JSON or sit in a fenced code block. The prompt carries the video's data as it is in the browser, with the same data whichever task it names. It also lists the video's YouTube tracks that the app sees, as `{ vssId, language, source }`, where `source` is `manual`, `asr` for auto-generated, or `translated`. In the prompt, `video` is one JSON object, and each other section has one JSON object per line.

### Through the Server

With the user's login, an agent reads a video with `videos/getFullSession` and writes changes back, as [Use the Server API](references/server-api.md) describes. A bookmark there points at its row by `captionId`, the row's server id, and that row's `idx` is the bookmark's `captionIdx`.

The three tasks can run on the server's data when the user asks for one without a prompt. Each task's page then describes how to write its result back to the server, unless the user asks for the JSON to import instead.

The server has the video as the user last pushed it, plus any edits made through the API since then. It lacks newer changes in the browser, such as bookmarks the user just made or a Fix captions result they imported, and the server can't tell whether such changes exist. So before working on a video, ask the user to push it unless they say the server is current. After an edit on the server, ask them to pull, because a push would replace it. [Sync With the App](references/server-api.md#sync-with-the-app) has the details.
