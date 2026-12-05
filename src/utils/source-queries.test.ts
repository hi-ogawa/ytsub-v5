import { QueryClient } from "@tanstack/react-query";
import { expect, expectTypeOf, test } from "vitest";
import { createSourceQueries } from "./source-queries.ts";

class CounterSource {
  count = 0;
  async getCount() {
    return { count: this.count };
  }
  async add(input: { amount: number }) {
    this.count += input.amount;
    return { count: this.count };
  }
}

test(createSourceQueries, async () => {
  const source = new CounterSource();
  const queries = createSourceQueries(source);
  const queryClient = new QueryClient();

  expect(queries.add.key({ amount: 1 })).toEqual(["add", { amount: 1 }]);
  expect(queries.getCount.queryOptions().queryKey).toEqual(["getCount"]);
  expect(await queryClient.fetchQuery(queries.getCount.queryOptions())).toEqual(
    { count: 0 },
  );

  const added = await queries.add.mutationOptions().mutationFn({ amount: 2 });
  expect(added).toEqual({ count: 2 });
  queryClient.setQueryData(queries.getCount.key(), added);
  expect(queryClient.getQueryData(queries.getCount.key())).toEqual({
    count: 2,
  });

  expectTypeOf(queryClient.getQueryData(queries.getCount.key())).toEqualTypeOf<
    { count: number } | undefined
  >();
  // @ts-expect-error The key carries its data type
  queryClient.setQueryData(queries.getCount.key(), { total: 1 });
});
