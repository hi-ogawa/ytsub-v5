import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { createBrowserRouter, RouterProvider } from "react-router";
import { Toaster } from "sonner";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import { createAppQueryClient } from "../lib/query-client.ts";
import type { Orpc } from "../lib/rpc-client.ts";
import { DeckDetailsPage } from "./routes/deck-details.tsx";
import { DeckListPage } from "./routes/deck-list.tsx";
import { DeckReviewPage } from "./routes/deck-review.tsx";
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

export function App({
  orpc,
  storage,
}: {
  orpc: Orpc;
  storage: CaptionStorage;
}) {
  const [router] = useState(() => createAppRouter({ orpc, storage }));
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-right" richColors />
    </QueryClientProvider>
  );
}

function createAppRouter({
  orpc,
  storage,
}: {
  orpc: Orpc;
  storage: CaptionStorage;
}) {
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
            { path: "/login", element: <LoginPage orpc={orpc} /> },
            { path: "/register", element: <RegisterPage orpc={orpc} /> },
          ],
        },
        {
          Component: AuthLayout,
          children: [
            {
              path: "/",
              element: <VideoListPage orpc={orpc} storage={storage} />,
            },
            {
              path: "/videos/:youtubeId",
              element: <VideoViewerPage orpc={orpc} storage={storage} />,
            },
            { path: "/decks", element: <DeckListPage orpc={orpc} /> },
            {
              path: "/decks/:deckId",
              element: <DeckDetailsPage orpc={orpc} />,
            },
            {
              path: "/decks/:deckId/review",
              element: <DeckReviewPage orpc={orpc} storage={storage} />,
            },
          ],
        },
      ],
    },
  ]);
}
