# Chrome Web Store Submission Details

Full listing details for the next Chrome Web Store submission. Copy-paste into the Developer Dashboard.

## Last Published

Version 0.2.0, built from [`ext-v0.2.0`](https://github.com/hi-ogawa/ytsub-v5/tree/ext-v0.2.0) and live on the store since 2026-03-15. It predates server sync and makes no server calls, so server deploys can't break it (see [Extension Compatibility](deployment.md#extension-compatibility)).

When the store approves a new version, tag the commit it was built from as `ext-v<version>` and update this section.

## Agent Workflow

When preparing a new version for submission:

1. **Review this doc** against the current codebase — check manifest version, feature list, privacy disclosures
2. **Review merged PRs since the last submission** — identify shipped features that aren't reflected in the store description
3. **Update this doc** — bump version, add new features to the description, fix any stale info
4. **Update the manifest** — bump `version` in `src/extension/public/manifest.json`, sync `description` with the store summary
5. **Update [Extension Compatibility](deployment.md#extension-compatibility)** — record the version being submitted. If it is the first version that calls the server, the section must now say that deploys keep the API compatible with it
6. **Commit and PR** — the user handles screenshots, build, upload, and submission manually

## Build & Package

```sh
pnpm build-ext   # build with production name "Zamak"
```

Upload `dist/extension.zip` to Chrome Web Store Developer Dashboard.

## Extension Name

```
Zamak — YouTube Dual Subtitles
```

## Version

```
0.2.0
```

## Summary (132 char limit)

```
Watch YouTube with dual-language subtitles side by side. Bookmark captions, view all bookmarks. For language learners.
```

## Description

```
Zamak adds a floating subtitle panel to YouTube that shows two languages side by side — perfect for language learners.

Features:
• Dual-language captions — see Korean + English (or any available pair) at the same time
• Click any caption line to seek the video to that timestamp
• Auto-scroll keeps the current caption visible as the video plays
• Resizable panel — drag to adjust width
• Floating action button to toggle the panel on/off
• Bookmark caption lines — select text to create bookmarks with notes
• Bookmark editor — review and edit bookmarks with AI prompt support (copy context to clipboard, paste into your favorite LLM)
• Video list — click the extension icon to see all your videos
• Settings dropdown — configure caption alignment, auto-scroll, and export data
• Adapts to YouTube's dark and light theme automatically
• Works with both manual and auto-generated YouTube subtitles
• Auto-translated captions — works even when only one language track is available
• Optional sign-in — sync bookmarks to the cloud across devices (no account required for local-only use)

How it works:
When you visit a YouTube video, Zamak fetches the available subtitle tracks and displays them in a side-by-side panel overlaid on the page. The panel syncs with video playback in real time. Select any text to bookmark it, then use the built-in editor to add translations and notes — or copy an AI prompt to get help from your favorite LLM. Click the Zamak icon to see all your videos at a glance.

Supported: Any YouTube video with subtitles. Works best with videos that have two or more language tracks, but also supports auto-translated captions for single-language videos.

The project is open source and the source code is available on https://github.com/hi-ogawa/ytsub-v5.
```

## Store URLs

These are entered in the Chrome Web Store Developer Dashboard fields:

- **Support URL**: `https://github.com/hi-ogawa/ytsub-v5/issues`
- **Privacy policy URL**: `https://github.com/hi-ogawa/ytsub-v5/blob/main/PRIVACY.md`

## Category

```
Education
```

## Language

```
English
```

## Screenshots

**How to capture:**

1. Open Chrome with the `chrome-extension-screenshot` profile — it's configured for 1280×800 at 1x pixel density (non-mobile)
2. Set up the scene (navigate to the right page, open panels, etc.)
3. DevTools → Cmd+Shift+P → "Capture full size screenshot" (or "Capture screenshot" for viewport only)

**Scenes to capture:**

1. The extension panel open on a YouTube video with dual subtitles visible
2. Close-up of the caption panel showing two language columns
3. The video list (full tab, opened via extension icon click) showing a list of videos

## Privacy

- **Single purpose description**:

  ```
  Display dual-language subtitles on YouTube videos for language learning, with the ability to bookmark caption lines for review.
  ```

- **Permissions justification** (`storage`):

  ```
  The extension uses chrome.storage.local to store the authentication token and username when the user signs in to sync bookmarks, and an optional server URL override.
  ```

- **Host permission justification** (`https://www.youtube.com/*`):

  ```
  The content script injects a dual-language subtitle panel into YouTube watch pages. It reads the video's subtitle tracks through YouTube's in-page player API and displays them side by side for language learners. Captions and bookmarks are stored in the extension's own IndexedDB, which the YouTube page reaches through a hidden extension frame. The scripts run only on youtube.com. The extension page optionally calls the project's own server for sign-in and bookmark sync with standard CORS requests. When signed in, its study page frames the project's player page, a static page on its own host, which plays the card's YouTube video.
  ```

- **Remote code**: No. All JavaScript is bundled in the extension package, with no external script tags, no `eval()`, and no remote Wasm. The extension page loads a Google Fonts stylesheet from `fonts.googleapis.com`. The study page frames the project's player page, which runs YouTube's IFrame API on its own origin, not in the extension, and exchanges only `postMessage` commands and playback state with it.

- **Data use disclosures**: describe what the extension handles, as [Data and sync](concepts/data-and-sync.md) and [Extension runtime](concepts/extension-runtime.md) explain it, and check it against the code before each submission:
  - Subtitle requests send the video ID and language to YouTube.
  - Captions, bookmarks, translations, and notes stay in the extension's IndexedDB. Display preferences stay in youtube.com localStorage.
  - Signing in is optional. It sends the username, password, and bookmark data to the project's own server, and keeps a session token in `chrome.storage.local`.
  - Nothing goes to a third-party server, and there is no analytics or tracking.

- **Privacy policy**: required, because the extension handles credentials when the user signs in. It states that credentials are used only for authentication, bookmark data syncs only to the project's own server, and nothing is shared with third parties.

Chrome Web Store counts any information "provided by a user or collected about a user" as user data ([Disclosure Requirements](https://developer.chrome.com/docs/webstore/program-policies/disclosure-requirements)), so the data above needs disclosing. All of it serves the extension's single purpose, so a privacy policy is enough and prominent in-product disclosure isn't required ([User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)).

## Test Instructions

The submission form asks for test credentials "if login, authentication, or specific setup is required" to access core functionality. Zamak's core features (dual subtitles, bookmarks) work fully without login — sign-in is optional for sync only. Leave this field blank unless login becomes required for core functionality.
