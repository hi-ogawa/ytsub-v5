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

Every edit sets a new edit time, and sync copies edit times exactly, so a difference always means an edit. The diagram shows the status each pair of answers leads to.

![](images/sync-state.svg)

## Push a Synced Video on Its Own

A video that was in sync before an edit pushes on its own once its edits stop for a while, or when its page is hidden or closed. Picking words comes in bursts, and each push rewrites the video's bookmarks, so waiting for a pause keeps it to a push or two per session. Right before pushing, the app checks the server's edit time again and pushes only when it still equals the synced one. Every other status waits for a click: a first push is a deliberate step, and a pull or a conflict would replace one side's edits.

## Reject a Push from a Stale Sync

A push sends the edit time of the client's last sync along with its own. The server writes the video only when its stored edit time still equals that synced one, and otherwise rejects the push, which the app shows as a conflict. Another device's push landing between the app's check and its push would otherwise be overwritten.
