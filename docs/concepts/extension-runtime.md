# Extension Runtime

The extension runs as separate pieces of JavaScript: the content script, the relay, the storage frame, the background, and the bookmarks page. Each one can do things the others can't, so most features need several of them to work together. This doc explains what each piece is for and how they send messages to each other.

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

Since YouTube's own scripts share the main world, so non Zamak-owned code can call the frame too. However, since the data is all based on YouTube's data on watch page, we consider this blabla is non issue in terms.

## Keep Server Calls and Secrets in the Background

The background service worker reads the session token and calls the server for the caption panel UI. The token stays out of the content script and Zamak credentials are not directly avaialable to other scripts on YouTube page.
