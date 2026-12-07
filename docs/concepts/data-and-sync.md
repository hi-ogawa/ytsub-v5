# Data and Sync

Your captions and bookmarks live in the browser first. The server keeps a copy that you push to and pull from. This doc explains what is stored where, how push and pull move a video, and where the copies can drift apart.

![](images/data-and-sync.svg)

## Give Each Video an Edit Time That Travels With It

Each video carries the time its content was last edited. The side that makes an edit sets it from its own clock, which is the browser for edits in the app and the server for edits made through its API. Push and pull copy it unchanged, so every copy of a video has the same edit time.

![](images/edit-time.svg)

## Decide the Sync Direction by Comparing Edit Times

Each push or pull records the edit time it synced. To decide the sync status, the app compares each side's current edit time with that synced one:

- **Did the local session change?** Its edit time differs from the synced one.
- **Did the server's copy change?** The server's edit time differs from the synced one.

Every edit sets a new edit time, and sync copies edit times exactly, so a difference always means an edit. Nothing checks which time is later, so clocks that disagree can't change the answer. The diagram shows the status each pair of answers leads to, including for videos missing from one side.

![](images/sync-state.svg)

## Push and Pull Whole Videos

Push and pull always move a whole video, and the receiving side replaces its copy. A push sends the session to the server, which replaces that video's captions and bookmarks. A pull fetches the server's copy and replaces the local session. Either one then records the synced edit time in the index.

Both the bookmarks page and the caption panel push and pull. In the extension, the panel goes through the background, as [Extension runtime](extension-runtime.md#keep-server-calls-and-secrets-in-the-background) explains. A conflict opens the bookmarks page, where you pick which copy to keep.

## Know Where an Open Page Can Fall Behind

Each page keeps what it shows of the video index in memory and updates it after its own writes. Writes from other pages show up after a reload.

The caption panel also holds its session in memory while you work, and reads the stored copy only when it opens. If another page saves that video's session while the panel is open, the panel keeps showing its older copy, and its next edit saves that copy over the newer one.

The panel checks the server's edit time at moments such as opening and regaining focus, and never polls on a timer. So its status can miss a server edit, and a push from the panel checks the server again first. If the server changed, the push stops instead of replacing the other device's edits.
