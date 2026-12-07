# Documentation

## Overview

- [Product overview](product.md): the problem Zamak solves, the four study steps, and the three setups: extension only, with an account, and with the web app.
- [Architecture overview](architecture.md): the extension, server, and web app, why only the extension can fetch subtitles, and the UI they share.
- [Extension runtime](extension-runtime.md): the content script, relay, background, and bookmarks page, the channels between them, and why the background goes through a YouTube tab.
- [Data and sync](data-and-sync.md): local-first content and the library state the server owns, caption sessions and the video index in each origin's storage, how sync status is decided, what push and pull replace, and where copies drift apart.

## Concepts

- [YouTube subtitle fetching](concepts/youtube-subtitle-fetching.md): how the extension follows yt-dlp's workarounds to fetch subtitles, and what to check when YouTube breaks it.

## Guides

- [Local development](development.md): set up the local server and database, and work on the web app and the extension.
- [E2E tests](e2e.md): how to run, write, and trace the web app, extension, and YouTube e2e tests.
- [Deployment](deployment.md): migrations, deploys, and secrets on Cloudflare Workers and D1.
- [Chrome Web Store submissions](chrome-store-submissions.md): the listing details and the steps for submitting a new version.

## Agent Skills

- [Zamak skill](../skills/zamak/SKILL.md): Zamak's data, where it is kept, and the work an agent can do on it, including the AI tasks that the app's prompts name. It links these agent guides:
  - [Pair a video's captions](../skills/zamak/references/pair-captions.md): choose a YouTube video's best subtitle sources, fix them and pair them with their translation into rows, and move existing bookmarks to the new rows.
  - [Create a video](../skills/zamak/references/tasks/create-video.md): make a video's rows from its YouTube subtitles and send it to the server without the app.
  - [Use the server API](../skills/zamak/references/server-api.md): log in, read and edit videos, bookmarks, and decks from a script or agent, and keep the server's copy current.
- [Burned-in captions skill](../skills/burned-in-captions/SKILL.md): read the captions burned into a video's picture and combine them with the ASR into a timed transcript.

## References

- [References](references.md): earlier ytsub versions, and similar language-learning tools built on video subtitles.
