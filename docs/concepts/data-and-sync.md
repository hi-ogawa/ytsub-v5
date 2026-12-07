# Data and Sync

Your captions and bookmarks live in the browser first. The server keeps a copy that you push to and pull from. This doc explains what is stored where, how push and pull move a video, and where the copies can drift apart.

Decks, cards, review logs, and whether a video is archived live only on the server, and devices read and write them there, so nothing below applies to them. They point at content by ids that push and pull keep, such as a bookmark's id.

![](images/data-and-sync.svg)

## Give Each Video an Edit Time That Travels With It

Each video carries the time its content was last edited. The side that makes an edit sets it from its own clock, which is the browser for edits in the app and the server for edits made through its API. Push and pull copy it unchanged, so every copy of a video has the same edit time.

![](images/edit-time.svg)

## Decide the Sync Direction by Comparing Edit Times

Each push or pull records the edit time it synced. To decide the sync status, the app compares each side's current edit time with that synced one:

- **Did the local session change?** Its edit time differs from the synced one.
- **Did the server's copy change?** The server's edit time differs from the synced one.

Every edit sets a new edit time, and sync copies edit times exactly, so a difference always means an edit. The diagram shows the status each pair of answers leads to.

![](images/sync-state.svg)
