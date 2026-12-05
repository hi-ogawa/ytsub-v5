import type { DataTag } from "@tanstack/react-query";

/**
 * React Query options for each async method of an object, keyed by the method
 * name and its arguments, so components sharing a query share its key without
 * writing it out
 */
export type SourceQueries<T> = {
  [K in keyof T & string]: T[K] extends (
    ...args: infer Args extends [] | [unknown]
  ) => Promise<infer Output>
    ? MethodQueries<K, Args, Output>
    : never;
};

interface MethodQueries<
  Name extends string,
  Args extends [] | [unknown],
  Output,
> {
  queryOptions: (...args: Args) => {
    queryKey: MethodQueryKey<Name, Args, Output>;
    queryFn: () => Promise<Output>;
  };
  mutationOptions: () => {
    mutationFn: (
      input: Args extends [infer Input] ? Input : void,
    ) => Promise<Output>;
  };
  /** The key `queryOptions` uses, typed so `setQueryData` checks the data */
  key: (...args: Args) => MethodQueryKey<Name, Args, Output>;
}

type MethodQueryKey<Name, Args extends unknown[], Output> = DataTag<
  [Name, ...Args],
  Output,
  Error
>;

/** Builds each method's options on access, calling the method on `source` */
export function createSourceQueries<T extends object>(
  source: T,
): SourceQueries<T> {
  return new Proxy({} as SourceQueries<T>, {
    get: (_target, name: string) => {
      const call = (...args: unknown[]) =>
        (source as Record<string, (...args: unknown[]) => Promise<unknown>>)[
          name
        ](...args);
      const key = (...args: unknown[]) => [name, ...args];
      return {
        queryOptions: (...args: unknown[]) => ({
          queryKey: key(...args),
          queryFn: () => call(...args),
        }),
        // One argument, since React Query passes its own context as the second
        mutationOptions: () => ({
          mutationFn: (input: unknown) => call(input),
        }),
        key,
      };
    },
  });
}
