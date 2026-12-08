import z from "zod";

/** A row's sort key, which a cursor holds for the last row of a page */
type CursorKey = (string | number)[];

/**
 * Split rows fetched with one more than `limit` into a page and the cursor
 * after it, which is absent on the last page
 */
export function slicePage<TRow>({
  rows,
  limit,
  getKey,
}: {
  rows: TRow[];
  limit: number;
  getKey: (row: TRow) => CursorKey;
}): { rows: TRow[]; nextCursor?: string } {
  if (rows.length <= limit) {
    return { rows };
  }
  const page = rows.slice(0, limit);
  return { rows: page, nextCursor: encodeCursor(getKey(page[limit - 1])) };
}

/** Validate a cursor from `slicePage` and decode its sort key with `schema` */
export function createCursorSchema<TKey extends z.ZodType<CursorKey>>(
  schema: TKey,
) {
  return z.string().transform((cursor, context): z.output<TKey> => {
    const result = schema.safeParse(decodeCursor(cursor));
    if (!result.success) {
      context.addIssue({ code: "custom", message: "Invalid cursor" });
      return z.NEVER;
    }
    return result.data;
  });
}

/** The cursor is opaque, so callers pass it back without depending on the key */
function encodeCursor(key: CursorKey): string {
  return btoa(JSON.stringify(key));
}

function decodeCursor(cursor: string): unknown {
  try {
    return JSON.parse(atob(cursor));
  } catch {
    return undefined;
  }
}
