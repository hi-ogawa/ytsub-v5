# Extension Runtime

The extension runs as separate pieces of JavaScript: the content script, the relay, the storage frame, the background, and the extension page. Each one can do things the others can't, so most features need several of them to work together. This doc explains what each piece is for and how they send messages to each other.

![](images/extension-runtime.svg)

## Split the Content Script Across Two Worlds

Each YouTube tab runs two scripts, because no single script can do both jobs:

- **The content script** reads YouTube's page config, `window.ytcfg`, to build subtitle requests, and it renders the caption panel on the watch page. Page globals are visible only from the page's main world, so it runs there.
- **The relay** forwards the content script's calls to the background and builds the storage frame's extension URL. Both need the `chrome.*` APIs, which exist only in Chrome's isolated world, so it runs there.

Both worlds share the page's DOM, so the content script finds the frame that the relay mounts and talks to it directly.

## Keep Data on the Extension's Origin

Browser storage belongs to an origin. If the content script stored captions itself, they would land in youtube.com storage, which the extension pages and the background can't open. So all data lives in IndexedDB on the extension's origin:

- **The extension pages and the background** run on the extension's origin, so they open the database directly.
- **The content script** runs on youtube.com, so it goes through a hidden storage frame. The frame is an extension page in an iframe, so it opens the same database, and it answers storage calls from youtube.com.

YouTube's own scripts share the main world, so code outside Zamak can call the frame too. This exposes nothing new, because the caption panel runs in that same world and already holds the captions and bookmarks, so those scripts could reach them anyway.

## Keep Server Calls and Secrets in the Background

The background service worker reads the session token and calls the server for the caption panel. The token stays out of the content script, so other scripts on the YouTube page can't read Zamak's credentials.

## Play the Study Page's Embed Through the Player Page

The study page plays each card's line in a YouTube embed. The web app controls the embed with YouTube's IFrame API script, but an extension page runs only scripts from its own package. An embed framed directly by an extension page fails too, because extension pages send no `Referer` and YouTube refuses an embed without one.

So the study page frames a small player page on an ordinary web origin, which runs YouTube's script and holds the embed. The diagram shows the messages the two exchange with `postMessage`:

![The extension's study page sends calls of YouTube's player functions, such as `cueVideoById` and `playVideo`, to the player page it frames, on its own static host. The player page runs YouTube's IFrame API on the embed it frames, and sends back ready, then the player state, time, and command count.](images/player-page.svg)

The player page is a universal YouTube player for extension pages, not part of the app. It makes no server calls and holds no session or data, so it's one static HTML file, `src/player/index.html`, served by a Worker of its own and framed at a fixed URL in every build. Published extensions keep framing the path they were built with, so a change that breaks the messages goes out at a new path. [Deployment](../deployment.md#player-page) covers deploying it.
