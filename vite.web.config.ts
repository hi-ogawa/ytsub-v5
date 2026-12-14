import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react({ compiler: true }),
    tailwindcss(),
    cloudflare({
      inspectorPort: false,
      types: { includeRuntime: false },
      persistState: process.env.APP_PERSIST_TO
        ? {
            path: process.env.APP_PERSIST_TO,
          }
        : undefined,
    }),
  ],
  server: {
    forwardConsole: true,
    cors: {
      origin: /^chrome-extension:\/\//,
    },
  },
});
