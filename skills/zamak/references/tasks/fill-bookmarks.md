# Fill bookmarks

Fill in the bookmarks the user names. Otherwise, fill in the ones whose `translation` is missing or empty. When every bookmark has one, the user wants them filled again, so return all of them. The bookmarks and the captions come from a prompt or from the server, as [Read and Write Data](../../SKILL.md#read-and-write-data) describes.

Read the lines around each bookmark before filling it, because the sense, the Hanja, and any joke often depend on the scene rather than on that one line.

```json
{
  "bookmarks": [
    { "id": "8b1e4d7a-2c95-4f3e-b6a1-d0f9e57c3a28" },
    {
      "id": "3f2a8c4e-91d7-4b6a-a5e0-7c18d2b94f63",
      "translation": "to be confused",
      "etymology": "",
      "notes": ""
    }
  ]
}
```

- `id`: the bookmark's `id`
- `translation`, `etymology`, `notes`: as [Vocab Fields](../vocab-fields.md) describes

List every bookmark of the video, the ones left as they are with only their `id`, because the app deletes a bookmark left out. It changes only the fields each entry gives.

## Write the Result to the Server

When the data came from the server, write each entry there with `bookmarks/updateBookmark { id, translation, etymology, notes }`, as [Edit a Video's Captions and Bookmarks](../server-api.md#edit-a-videos-captions-and-bookmarks) describes. Then ask the user to pull the video.
