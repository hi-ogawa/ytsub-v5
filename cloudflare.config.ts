import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/server/index.ts" with { type: "cf-worker" };

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: "zamak",
    compatibilityDate: "2026-03-03",
    entrypoint,
    workersDev: true,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      // Previews of non-production branches share one staging database. See docs/deployment.md.
      DB: isPreview
        ? bindings.d1({
            name: "zamak-staging",
            id: "7cc3f1ba-42a6-4186-96ab-65f0d756fe89",
          })
        : bindings.d1({
            name: "zamak",
            id: "2ba37284-043a-405b-ad1d-b045f96387b1",
          }),
      AUTH_SECRET: bindings.secret(),
    },
  },
}));
