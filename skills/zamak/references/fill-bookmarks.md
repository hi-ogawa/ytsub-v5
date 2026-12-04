# Fill bookmarks

Fill in the bookmarks that have no `translation`, and leave the others out of the result. When every bookmark has one, the user wants them filled again, so return all of them. [Data](../SKILL.md#data) describes the bookmarks and the captions, and [Data in a Prompt](../SKILL.md#data-in-a-prompt) how a prompt carries them.

Read the lines around each bookmark before filling it, because the sense, the Hanja, and any joke often depend on the scene rather than on that one line.

```json
{
  "type": "fill-bookmarks",
  "entries": [
    {
      "id": "abc-123",
      "translation": "to be confused",
      "etymology": "",
      "notes": ""
    }
  ]
}
```

- `id`: the bookmark's `id` from the prompt
- `translation`, `etymology`, `notes`: as [Vocab Fields](vocab-fields.md) describes

The app replaces these three fields of each bookmark in the result.
