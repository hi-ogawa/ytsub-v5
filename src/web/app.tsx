import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { createBrowserRouter, RouterProvider } from "react-router";
import { Toaster } from "sonner";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import { createAppQueryClient } from "../lib/query-client.ts";
import { DecksRoute, ReviewRoute } from "./routes/decks.tsx";
import { LoginPage, RegisterPage } from "./routes/login.tsx";
import {
  AppLayout,
  AuthLayout,
  authLoader,
  GuestLayout,
} from "./routes/root.tsx";
import { VideoListPage } from "./routes/video-list.tsx";
import { VideoViewerPage } from "./routes/video-viewer.tsx";

const queryClient = createAppQueryClient();

export function App({ storage }: { storage: CaptionStorage }) {
  const [router] = useState(() => createAppRouter(storage));
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-right" richColors />
    </QueryClientProvider>
  );
}

function createAppRouter(storage: CaptionStorage) {
  return createBrowserRouter([
    {
      path: "/_preview",
      lazy: () => import("./preview/preview-page.tsx"),
      HydrateFallback: () => null,
    },
    {
      id: "root",
      loader: authLoader,
      HydrateFallback: () => null,
      children: [
        {
          element: <AppLayout storage={storage} />,
          children: [
            {
              Component: GuestLayout,
              children: [
                { path: "/login", Component: LoginPage },
                { path: "/register", Component: RegisterPage },
              ],
            },
            {
              Component: AuthLayout,
              children: [
                { path: "/", element: <VideoListPage storage={storage} /> },
                {
                  path: "/videos/:youtubeId",
                  element: <VideoViewerPage storage={storage} />,
                },
                { path: "/decks", Component: DecksRoute },
              ],
            },
          ],
        },
        // The review screen renders the app's header itself, with its counts
        {
          Component: AuthLayout,
          children: [
            {
              path: "/decks/:deckId/review",
              element: <ReviewRoute storage={storage} />,
            },
          ],
        },
      ],
    },
  ]);
}
