import type { D1Database } from "@cloudflare/workers-types";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { expect, expectTypeOf, onTestFinished, test } from "vitest";
import { getPlatformProxy } from "wrangler";
import { mapResult } from "./drizzle-map-result.ts";

const numbersTable = sqliteTable("numbers", { value: integer().notNull() });

test(mapResult, async () => {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
  onTestFinished(() => proxy.dispose());
  const db = drizzle(proxy.env.DB);
  await db.run(sql`create table numbers (value integer not null)`);
  await db.insert(numbersTable).values([{ value: 1 }, { value: 2 }]);

  const [rows, sum, doubledSum] = await db.batch([
    db.select().from(numbersTable),
    mapResult(db.select().from(numbersTable), (rows) =>
      rows.reduce((total, row) => total + row.value, 0),
    ),
    mapResult(
      mapResult(db.select().from(numbersTable), (rows) =>
        rows.map((row) => row.value),
      ),
      (values) => values.reduce((total, value) => total + value * 2, 0),
    ),
  ]);

  expect(rows).toEqual([{ value: 1 }, { value: 2 }]);
  expect(sum).toBe(3);
  expect(doubledSum).toBe(6);
  expectTypeOf(rows).toEqualTypeOf<{ value: number }[]>();
  expectTypeOf(sum).toEqualTypeOf<number>();
  expectTypeOf(doubledSum).toEqualTypeOf<number>();
});
