import { z } from "zod";
import { withUseValue } from "../components/use-store-value.ts";
import { createLocalStorageStore } from "../utils/local-storage-store.ts";

export type ReviewChartView = "state" | "rating";

const PREFERENCES_SCHEMA = z
  .object({
    reviewChartView: z.enum(["state", "rating"]).catch("state"),
  })
  .catch({ reviewChartView: "state" });

export const statsPreferences = withUseValue(
  createLocalStorageStore({
    key: "zamak:stats",
    parse: (stored) => PREFERENCES_SCHEMA.parse(stored),
  }),
);
