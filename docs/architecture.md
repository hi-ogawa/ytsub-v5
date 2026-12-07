# Architecture Overview

## System Shape

This doc explains how Zamak is built.

The system has three parts:

- **The Chrome extension** is the main client surface that can fetch videos from YouTube, and it runs without the server or a login.
- **The server** serves the API, and it stores each user's data.
- **The web app** is a static client application. It requires a server login. It reuses the same pages as the extension and serves mobile usage, where study happens.

The application doesn't integrate with an AI service on its own. The LLM step goes through the prompts provided in the application or through a local harness via skills.

## Fetch Subtitles Where Only the Extension Can

Only a script running on a youtube.com page can get subtitles. The page's origin lets it call YouTube's internal APIs without CORS errors, and the page holds the values that the API calls need. A server or the web app has neither, so new videos come from the extension. An agent can also add a video without the extension. It fetches the subtitles with yt-dlp and sends them to the server API.

YouTube also requires a proof-of-origin token for subtitles requested by its web client. The extension avoids it by asking for the video as a mobile client, the same workaround yt-dlp uses. See [YouTube subtitle fetching](concepts/youtube-subtitle-fetching.md) for how to follow yt-dlp when YouTube breaks this.

## Share One UI Across the Extension and the Web App

The extension and the web app render the same two pages from shared components:

- **The caption panel** shows dual captions and handles bookmarking and the AI workflow. The extension draws it over YouTube's video page inside a shadow root. The web app shows it at `/videos/:id` next to an embedded player.
- **The bookmarks page** lists your bookmarked videos with their sync status. The extension opens it as `bookmarks.html` in a full tab when you click its icon. The web app serves it at `/`.

The pages differ where the two surfaces do. The web app can't fetch from YouTube, so its caption panel only opens a session already pulled from the server, and it has no controls for building a new one:

|                                              | 🧩 Extension               | 🌐 Web app                 |
| -------------------------------------------- | -------------------------- | -------------------------- |
| Works without login                          | ✅ login only to sync      | ❌                         |
| Caption source                               | ▶️ YouTube's tracks        | ☁️ pulled session only     |
| Track picker, alignment strategy             | ✅                         | ❌ language label          |
| Starts a new session                         | ✅                         | ❌ pull first              |
| Floating, resizable panel                    | ✅                         | ❌ fixed beside the player |
| Player                                       | ▶️ YouTube's video element | 📺 YouTube embed           |
| Runs on phones                               | ❌                         | ✅                         |
| Bookmarks, AI prompts, export, push and pull | ✅                         | ✅                         |

[Extension runtime](extension-runtime.md) explains how the extension's pieces talk to each other. [Data and sync](data-and-sync.md) explains where data is stored and how it moves between the browser and the server.
