import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createHashRouter, RouterProvider } from "react-router";
import { Toaster } from "sonner";
import { idbCaptionStorage } from "../lib/caption-storage-idb.ts";
import { videoIndexStore } from "../lib/caption-storage.ts";
import { createAppQueryClient } from "../lib/query-client.ts";
import { setRpcConfig } from "../lib/rpc-client.ts";
import { chromeStorage } from "./lib/chrome-storage.ts";
import { getServerUrl } from "./lib/server-url.ts";
import { LoginPage } from "./routes/login.tsx";
import { RegisterPage } from "./routes/register.tsx";
import { GuestLayout, RootLayout } from "./routes/root.tsx";
import { VideoListPage } from "./routes/video-list.tsx";
import "../styles.css";

const queryClient = createAppQueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

async function main() {
  await videoIndexStore.connect(idbCaptionStorage);
  const serverUrl = await getServerUrl();

  // Configure RPC to use extension server URL + bearer token auth
  setRpcConfig({
    url: async () => new URL("/api", serverUrl),
    fetch: async (request) => {
      const token = await chromeStorage.get<string>("session-token");
      if (token) {
        const headers = new Headers(
          request instanceof Request ? request.headers : undefined,
        );
        headers.set("authorization", `Bearer ${token}`);
        request = new Request(request, { headers });
      }
      return fetch(request);
    },
  });

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={createAppRouter(serverUrl)} />
        <Toaster position="top-right" richColors />
      </QueryClientProvider>
    </StrictMode>,
  );
}

/** The web app's paths, kept in the URL's hash so a reload stays on the page */
function createAppRouter(serverUrl: string) {
  return createHashRouter([
    {
      Component: RootLayout,
      children: [
        {
          path: "/",
          element: (
            <VideoListPage storage={idbCaptionStorage} serverUrl={serverUrl} />
          ),
        },
        {
          Component: GuestLayout,
          children: [
            {
              path: "/login",
              element: <LoginPage serverUrl={serverUrl} />,
            },
            {
              path: "/register",
              element: <RegisterPage serverUrl={serverUrl} />,
            },
          ],
        },
      ],
    },
  ]);
}

main();
