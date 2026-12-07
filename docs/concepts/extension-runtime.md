# Extension Runtime

The extension runs as separate pieces of JavaScript: the content script, the relay, the storage frame, the background, and the bookmarks page. Each one can do things the others can't, so most features need several of them to work together. This doc explains what each piece is for and how they send messages to each other.

![](images/extension-runtime.svg)

## Split the Content Script Across Two Worlds

Each YouTube tab runs two scripts, because no single script can do both jobs:

- **The content script** reads YouTube's page config, `window.ytcfg`, to build subtitle requests, and it renders the caption panel on the watch page. Page globals are visible only from the page's main world, so it runs there.
- **The relay** forwards the content script's calls to the background and builds the storage frame's extension URL. Both need the `chrome.*` APIs, which exist only in Chrome's isolated world, so it runs there.

Both worlds share the page's DOM, so the content script finds the frame that the relay mounts and talks to it directly. The two scripts talk through window messages, which never leave the tab. A BroadcastChannel would reach every YouTube tab, which froze the browser with two tabs open in [issue #184](https://github.com/hi-ogawa/ytsub-v5/issues/184).

## Keep Data on the Extension's Origin

Browser storage belongs to an origin. If the content script stored captions itself, they would land in youtube.com storage, which the bookmarks page and the background can't open. So all data lives in IndexedDB on the extension's origin:

- **The bookmarks page and the background** run on the extension's origin, so they open the database directly.
- **The content script** runs on youtube.com, so it goes through a hidden storage frame. The frame is an extension page in an iframe, so it opens the same database, and it answers storage calls from youtube.com.

YouTube's own scripts share the main world and can call the frame too. They could already read and overwrite this data when it lived in youtube.com storage, so the frame exposes nothing new. The session token isn't in this storage.

## Keep Server Calls and Secrets in the Background

The background service worker reads the session token and calls the server for the caption panel, including its sync status checks, pushes, and pulls. The token stays out of the content script, because the content script shares its world with YouTube's own scripts.

The bookmarks page is an extension page, so it reads the token and calls the server itself, without a YouTube tab open.
