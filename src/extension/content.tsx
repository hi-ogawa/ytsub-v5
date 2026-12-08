import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PortalContainerProvider } from "../components/ui/portal-container.tsx";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import { createShadowHost } from "../utils/shadow-root.ts";
import type { bgRpcHandlers } from "./background.ts";
import { CaptionOverlay } from "./components/caption-overlay.tsx";
import { useExtensionSync } from "./components/use-extension-sync.ts";
import contentCss from "./content.css?inline";
import { createRuntimeRelayRpc } from "./lib/extension-rpc.ts";
import { createBridgeStorage } from "./lib/storage-bridge.ts";
import {
  subscribeWatchPage,
  subscribeYouTubeTheme,
} from "./lib/youtube-page.ts";

declare const __BUILD_TIME__: string;
declare const __GIT_REV__: string;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

const bgRpc = createRuntimeRelayRpc<typeof bgRpcHandlers>();

function main() {
  console.log(`[zamak] build: ${__BUILD_TIME__} (${__GIT_REV__})`);
  const storage = createBridgeStorage();

  subscribeWatchPage({
    onEnter: (youtubeId) => mountOverlay({ storage, youtubeId }),
  });
}

function mountOverlay({
  storage,
  youtubeId,
}: {
  storage: CaptionStorage;
  youtubeId: string;
}) {
  const { host, container } = createShadowHost({
    id: "zamak-host",
    css: contentCss,
    style: {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      pointerEvents: "none",
      fontFamily: "'Roboto', 'Arial', sans-serif",
      fontSize: "14px",
    },
  });
  // Without a language of its own, the panel takes YouTube's UI language, and
  // a Korean UI would give English text the :lang(ko) font stack, whose glyphs
  // are taller than the line height and overflow short scroll boxes.
  host.lang = "en";

  const unsubscribeTheme = subscribeYouTubeTheme((dark) => {
    container.classList.toggle("dark", dark);
    host.classList.toggle("dark", dark);
  });

  createRoot(container).render(
    <StrictMode>
      <PortalContainerProvider value={container}>
        <QueryClientProvider client={queryClient}>
          <CaptionOverlay
            storage={storage}
            youtubeId={youtubeId}
            useSync={({ youtubeId }) =>
              useExtensionSync({ storage, bgRpc, youtubeId })
            }
            videoListPageTarget={{
              type: "handler",
              onOpen: () => bgRpc.openVideoList(),
            }}
          />
        </QueryClientProvider>
      </PortalContainerProvider>
    </StrictMode>,
  );

  return () => {
    unsubscribeTheme();
    host.remove();
  };
}

main();
