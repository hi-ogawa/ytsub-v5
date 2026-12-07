# Architecture Overview

## System Shape

This doc explains how Zamak is built.

The system has three parts:

- **The Chrome extension** is the main client surface that can fetch videos from YouTube, and it runs without the server or a login.
- **The server** serves the API, and it stores each user's data.
- **The web app** is a static client application. It requires a server login. It reuses the same pages as the extension and serves mobile usage, where study happens.

The application doesn't integrate with an AI service on its own. The LLM step goes through the prompts provided in the application or through a local harness via skills.

## Fetch Subtitles Where Only the Extension Can

Only a script running on a youtube.com page can get subtitles. The page's origin lets it call YouTube's internal APIs without CORS errors, and the page holds the values that the API calls need. A server or the web app has neither, so new videos come from the extension. An local agent harness can also add a video without the extension by fetching the subtitles with yt-dlp and sending them to the server API.

YouTube also requires a proof-of-origin token for subtitles requested by its web client. The extension avoids it by asking for the video as a mobile client, the same workaround yt-dlp uses. See [YouTube subtitle fetching](concepts/youtube-subtitle-fetching.md) for how to follow yt-dlp when YouTube breaks this.
