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

## Keep Library State on the Server

Only content syncs by edit time. Library state belongs to the server alone. The table compares the two:

|                   | Content                                  | Library state                                              |
| ----------------- | ---------------------------------------- | ---------------------------------------------------------- |
| What it includes  | Captions, bookmarks, and a video's title | Decks, cards, review logs, and whether a video is archived |
| Where it's edited | On a device, often offline               | On the server, which devices read from                     |
| How it moves      | Push and pull of a whole video           | Each change is written to the server directly              |

Library state points at content by ids that push and pull keep, such as a bookmark's id, so a card survives when its video is pulled again. It needs that content on the server first, so adding a card needs its bookmark pushed.

Archiving shows why the two stay apart. If the archived flag synced as content, archiving would give the video a new edit time and move it to the top of the video list, the opposite of setting it aside. So archiving leaves the edit time and the sync status alone.
