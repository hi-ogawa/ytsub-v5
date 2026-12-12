import type { RunnableQuery } from "drizzle-orm/runnable-query";

/** The internal side of a Drizzle query that `db.batch` calls */
interface PreparableQuery {
  _prepare(): {
    mapResult(response: unknown, isFromBatch?: boolean): unknown;
  };
}

/**
 * A query for `db.batch` whose result `transform` maps, so the batch's tuple
 * holds the mapped value in its place
 */
export function mapResult<TRows, TResult>(
  query: RunnableQuery<TRows, "sqlite">,
  transform: (rows: TRows) => TResult,
): RunnableQuery<TResult, "sqlite"> {
  // `_prepare` and `mapResult` are Drizzle internals, which the D1 batch
  // calls on each item. The unit test runs a real batch to catch a change.
  const mapped: RunnableQuery<TResult, "sqlite"> & PreparableQuery = {
    // Drizzle declares `result` for types only
    _: { dialect: "sqlite" } as RunnableQuery<TResult, "sqlite">["_"],
    _prepare() {
      const prepared = (query as unknown as PreparableQuery)._prepare();
      const mapRows = prepared.mapResult.bind(prepared);
      prepared.mapResult = (response, isFromBatch) =>
        transform(mapRows(response, isFromBatch) as TRows);
      return prepared;
    },
  };
  return mapped;
}
