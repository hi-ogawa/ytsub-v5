import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { createBrowserRouter, RouterProvider } from "react-router";
import { Toaster } from "sonner";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import { createAppQueryClient } from "../lib/query-client.ts";
import { DeckDetailsPage } from "./routes/deck-details.tsx";
import { DeckListPage } from "./routes/deck-list.tsx";
import { DeckReviewPage } from "./routes/deck-review.tsx";
import { DeckStatsPage } from "./routes/deck-stats.tsx";
import { LoginPage } from "./routes/login.tsx";
import { RegisterPage } from "./routes/register.tsx";
import {
  AuthLayout,
  authLoader,
  GuestLayout,
  RootLayout,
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
      element: <RootLayout />,
      loader: authLoader,
      HydrateFallback: () => null,
      children: [
        {
          Component: GuestLayout,
          children: [
            { path: "/login", element: <LoginPage storage={storage} /> },
            { path: "/register", element: <RegisterPage storage={storage} /> },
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
            { path: "/decks", element: <DeckListPage storage={storage} /> },
            {
              path: "/decks/:deckId",
              element: <DeckDetailsPage storage={storage} />,
            },
            {
              path: "/decks/:deckId/review",
              element: <DeckReviewPage storage={storage} />,
            },
            {
              path: "/decks/:deckId/stats",
              element: <DeckStatsPage storage={storage} />,
            },
          ],
        },
      ],
    },
  ]);
}
