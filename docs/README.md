# Documentation

## Overview

- [Overview](overview.md): the problem Zamak solves, how a learner studies a video, and the extension, server, and web app.

## Concepts

- [Extension runtime](concepts/extension-runtime.md): the content script, relay, storage frame, background, and extension page, why data and the session token live where they do, and how the study page plays its embed.
- [Data and sync](concepts/data-and-sync.md): where captions and bookmarks are stored, the edit time each video carries, and how sync status is decided.
- [YouTube subtitle fetching](concepts/youtube-subtitle-fetching.md): why only the extension can fetch subtitles, how it follows yt-dlp's workarounds, and what to check when YouTube breaks it.
- [Random new card order](concepts/random-new-card-order.md): why the random order stores an exponential position above the cursor, so a card added during study joins the shuffle instead of jumping ahead.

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
