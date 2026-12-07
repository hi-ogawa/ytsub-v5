# Architecture Overview

## System Shape

This doc explains how Zamak is built.

The system has three parts:

- **The Chrome extension** is the main client surface that can fetch videos from YouTube, and it runs without the server or a login. [YouTube subtitle fetching](concepts/youtube-subtitle-fetching.md) explains why only the extension can fetch them.
- **The server** serves the API, and it stores each user's data.
- **The web app** is a static client application. It requires a server login. It reuses the same pages as the extension and serves mobile usage, where study happens.

The application doesn't integrate with an AI service on its own. The LLM step goes through the prompts provided in the application or through a local harness via skills.
