# Extension Runtime

The extension runs as five separate pieces of JavaScript. Each one can do things the others can't, so most features need several of them to work together. This doc explains what each piece is for and how they send messages to each other.

![Each YouTube tab runs the content script and the relay, and the relay mounts a hidden storage frame from the extension. The content script calls the background through the relay, and reads and writes storage through the frame, which sends change notices back. The frame, the video list, and the background all open the same IndexedDB on the extension's origin.](images/extension-runtime.svg)

## Split the Content Script Across Two Worlds

Chrome runs content scripts in an isolated world by default. An isolated script shares the page's DOM, but not its JavaScript globals. It can use the `chrome.*` extension APIs. A script in the page's main world is the opposite: it sees the page's globals, but it has no extension APIs.

The extension needs both, so each YouTube tab runs two scripts:

- **The content script** runs in the main world. It reads YouTube's own page config (`ytcfg`) to build subtitle requests and renders the caption panel.
- **The relay** runs in the isolated world. It has no UI. It forwards the content script's calls to the background, and it mounts the storage frame.

The two worlds can't call each other's functions, so they send each other window messages on the `zamak:rpc` channel. The content script posts a request with an ID. The relay forwards it to the background, then posts the response, and the content script matches it by ID. A window message never leaves the tab, and each message is tagged as a request or a response, so a listener never answers a response. A BroadcastChannel would reach the relays in every YouTube tab, and their responses would reach every tab too. That was [issue #184](https://github.com/hi-ogawa/ytsub-v5/issues/184), which froze the browser with two YouTube tabs open.

## Keep Data on the Extension's Origin

Browser storage belongs to an origin. If the content script stored captions itself, they would land in youtube.com storage, which the video list and the background can't open. So the extension keeps sessions and the video index in IndexedDB on its own origin, and every piece reaches the same database:

- **The video list and the background** run on the extension's origin, so they open the database directly.
- **The content script** runs on youtube.com, so it goes through a hidden storage frame. The frame is a page from the extension, loaded in an iframe, so it runs on the extension's origin and opens the same database. Chrome gives an extension frame the same storage as the extension's own pages when the extension has host permission for the site around it.

The main world has no `chrome.runtime` to build the frame's URL, so the relay mounts the frame. The two load in either order. The frame announces itself when it starts, and the content script sends a hello that the frame answers, so the content script finds the frame whichever loads first. After that, the content script sends each read or write to the frame with `postMessage`, and the frame posts the result back. Both sides check the other's origin on every message. The frame answers only youtube.com, and it calls whichever storage method a message names, so a method added to the storage reaches the content script without any wiring. The session token isn't in this storage, so the frame never offers it. YouTube's own scripts share the main world and can call the frame too, but they could already read the youtube.com storage that held this data before, and they could already overwrite any session through the writes the caption panel needs, so serving the rest of the storage exposes nothing new.

If the extension updates while a tab is open, the tab's frame stops answering. A call that gets no answer fails with a message to reload the page.

## Keep the Index Current After Each Write

The caption panel needs only this video's index entry, for its sync status. It reads the entry through the frame, and reads it again on each change notice.

Every write to the database posts a notice with the new index to listeners on the same page. The frame forwards its notices to its content script, so a YouTube tab's sync status follows the writes that tab makes. Other pages see the write after they reload, as [Know Where an Open Page Can Fall Behind](data-and-sync.md#know-where-an-open-page-can-fall-behind) describes.

## Keep Server Calls and Secrets in the Background

The background service worker holds no UI. It handles calls from the content script and talks to the server.

When the caption panel opens, and again when [its sync status](data-and-sync.md#push-and-pull-whole-videos) needs a fresh check, the content script asks the background for the video's sync status. The background reads the session token from `chrome.storage.local`, calls the server, and returns whether you're signed in and when the server last changed the video. The token stays out of the content script, which shares its world with YouTube's own scripts. A push from the panel also goes through the background, which reads the session from the database and sends it to the server. A pull from the panel only fetches the session through the background, and the panel applies it to the session it holds. [Data and sync](data-and-sync.md) describes what push and pull do with the data.

## Run the Video List and the Decks as an Extension Page

The video list is an extension page, so it has the `chrome.*` APIs and the database directly, and needs no relay. It calls the server itself for signing in, listing the server's videos, pushing, pulling, and deleting, and it adds the session token from `chrome.storage.local` to each request. A YouTube tab doesn't need to be open for any of it.

Signed in, the same page shows the deck, study, and stats pages. They call the server for decks and cards the same way, and the study page reads each card's captions and bookmark from the database, so a card's video has to be pulled first.

## Play the Study Page's Embed Through the Server's Player Page

The study page plays each card's line in a YouTube embed. The web app runs YouTube's IFrame API script in its own page to control the embed, but an extension page runs only scripts from its own package. An embed framed directly from the extension page fails too, because extension pages send no `Referer` and YouTube refuses an embed without one.

So the study page frames a small player page from the server, which runs YouTube's script and holds the embed. The two talk with `postMessage`:

![The extension's study page sends cue, play, pause, and seek to the player page it frames, on the server's origin. The player page runs YouTube's IFrame API on the embed it frames, and sends back ready, then the player state, time, and command count.](images/player-page.svg)

- **The study page's player object** stands in for YouTube's player, so the study page uses it the same way in both apps. It sends each command to the player page and answers the study page's reads from the last state the page reported. While the video plays, it moves that position on by the time since the report, so the rows follow without a message every frame. It applies its own seeks and pauses at once, and ignores a report that the page sent before running its latest command, so the line's repeat doesn't seek twice.
- **The player page** takes commands only from the page that frames it, and posts its reports only to that page. It reports the state whenever YouTube's state changes, after each command, and every quarter second while playing. It holds nothing but the player, so it doesn't check which page frames it. Another site that frames it gets only what YouTube's own IFrame API gives it.

The extension page may play with sound without a tap, and Chrome passes that down to the embed two frames below it.

The player page deploys with the server, while published extensions keep the version they were built with, so the messages have to keep working across both. [Deployment](deployment.md#extension-compatibility) covers that.
