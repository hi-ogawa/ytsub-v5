/**
 * Split rows fetched with one more than `limit` into a page and the cursor for
 * the next page, which is the last row's sort key and is absent on the last
 * page
 */
export function slicePage<TRow, TCursor>({
  rows,
  limit,
  getCursor,
}: {
  rows: TRow[];
  limit: number;
  getCursor: (row: TRow) => TCursor;
}): { rows: TRow[]; nextCursor?: TCursor } {
  if (rows.length <= limit) {
    return { rows };
  }
  const page = rows.slice(0, limit);
  return { rows: page, nextCursor: getCursor(page[limit - 1]) };
}
