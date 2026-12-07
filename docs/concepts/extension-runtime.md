# Extension Runtime

The extension runs as separate pieces of JavaScript: the content script, the relay, the storage frame, the background, and the bookmarks page. Each one can do things the others can't, so most features need several of them to work together. This doc explains what each piece is for and how they send messages to each other.

![](images/extension-runtime.svg)

## Split the Content Script Across Two Worlds

Chrome runs content scripts in an isolated world by default. An isolated script shares the page's DOM and can use the `chrome.*` extension APIs, but it can't see the page's JavaScript globals. A script in the page's main world sees those globals but has no extension APIs. The extension needs both, so each YouTube tab runs two scripts:

- **The content script** runs in the main world. It reads YouTube's page config to build subtitle requests, and it renders the caption panel.
- **The relay** runs in the isolated world. It forwards the content script's calls to the background. It also mounts the storage frame, because only it can build the frame's extension URL. The content script then finds the frame in the shared DOM and talks to it directly.

The two talk through window messages, which never leave the tab. A BroadcastChannel would reach every YouTube tab, which froze the browser with two tabs open in [issue #184](https://github.com/hi-ogawa/ytsub-v5/issues/184).

## Keep Data on the Extension's Origin

Browser storage belongs to an origin. If the content script stored captions itself, they would land in youtube.com storage, which the bookmarks page and the background can't open. So all data lives in IndexedDB on the extension's origin:

- **The bookmarks page and the background** run on the extension's origin, so they open the database directly.
- **The content script** runs on youtube.com, so it goes through a hidden storage frame. The frame is an extension page in an iframe, so it opens the same database, and it answers storage calls from youtube.com.

YouTube's own scripts share the main world and can call the frame too. They could already read and overwrite this data when it lived in youtube.com storage, so the frame exposes nothing new. The session token isn't in this storage.

## Keep Server Calls and Secrets in the Background

The background service worker reads the session token and calls the server for the caption panel, including its sync status checks, pushes, and pulls. The token stays out of the content script, because the content script shares its world with YouTube's own scripts.

The bookmarks page is an extension page, so it reads the token and calls the server itself, without a YouTube tab open.
