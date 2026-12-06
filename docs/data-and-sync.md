# Data and Sync

Your captions and bookmarks live in the browser first. The server keeps a copy that you push to and pull from by hand, one video at a time. This doc explains what is stored where, how push and pull move a video, and where the copies can drift apart.

![The extension keeps caption sessions and the video index in IndexedDB on its own origin, where YouTube tabs reach it through a hidden frame. The web app keeps the same layout on its own origin. Both push to and pull from the server.](images/data-and-sync.svg)

## Keep Each Video as a Caption Session

A caption session holds everything about one video: its title and channel, the two caption tracks you picked, the merged caption rows, and your bookmarks. Each bookmark points at a caption row and a position in its text, and it carries the translation, etymology, and notes that you or the LLM filled in.

Sessions are stored in IndexedDB, one record per video, and the caption panel saves the whole session after every change. A saved session needs nothing from YouTube, so a video reopens with its captions even when YouTube refuses the request.

Each client keeps its sessions on its own origin. [Extension runtime](extension-runtime.md#keep-data-on-the-extensions-origin) explains how a YouTube tab reaches the extension's.

## List Videos From a Small Index

Opening every session just to draw the bookmarks page would be slow, so the same database also keeps a video index, one small entry per listed video. An entry holds what the list shows, such as the title and bookmark count, and the edit times that decide its sync status. Saving a session updates its entry in the same transaction, so the two never disagree.

## Give Each Video an Edit Time That Travels With It

Each video carries the time its content was last edited. The side that makes an edit sets it from its own clock: the browser for edits in the app, the server for edits made through its API. Push and pull copy it unchanged, like the captions and bookmarks, so every copy of a video has the same edit time.

![Device A edits at 10:00 and pushes at 10:30. The server keeps the edit time 10:00. Device B, whose clock is three minutes behind, pulls and keeps the edit time 10:00. The edit time is the same on every side, and B's clock never stamps it.](images/edit-time.svg)

The bookmarks page lists the most recently edited videos first. Syncing never changes the edit time, so it never moves a card, and every device lists the videos in the same order.

## Decide the Sync Direction by Comparing Edit Times

Each push or pull also records the edit time it synced. The sync status asks whether each side's edit time still equals that recorded one:

- **Did the local session change?** Its edit time differs from the synced one.
- **Did the server's copy change?** The server's edit time differs from the synced one.

Every edit sets a new edit time, and sync copies edit times exactly, so a difference always means an edit. Nothing checks which time is later, so clocks that disagree can't change the answer.

![The two checks are local changed, editedAt ≠ syncedEditedAt, and server changed, the server's edited_at ≠ syncedEditedAt. When the video was synced before and both copies exist, the checks decide: neither changed is synced, only local is push, only server is pull, and both is conflict. When something is missing, rules decide first: no local copy is pull, never synced and not on the server is push, never synced but on the server is conflict, and synced but removed from the server is push.](images/sync-state.svg)

## Push and Pull Whole Videos

Push and pull always move a whole video, and the receiving side replaces its copy. A push sends the session to the server, which replaces that video's captions and bookmarks. A pull fetches the server's copy and replaces the local session. Either one then records the synced edit time in the index.

Both the bookmarks page and the caption panel push and pull. In the extension, the panel goes through the background, as [Extension runtime](extension-runtime.md#keep-server-calls-and-secrets-in-the-background) explains. A conflict opens the bookmarks page, where you pick which copy to keep.

## Know Where an Open Page Can Fall Behind

Each page keeps what it shows of the video index in memory and updates it after its own writes. Writes from other pages show up after a reload.

The caption panel also holds its session in memory while you work, and reads the stored copy only when it opens. If another page saves that video's session while the panel is open, the panel keeps showing its older copy, and its next edit saves that copy over the newer one.

The panel checks the server's edit time at moments such as opening and regaining focus, and never polls on a timer. So its status can miss a server edit, and a push from the panel checks the server again first. If the server changed, the push stops instead of replacing the other device's edits.
