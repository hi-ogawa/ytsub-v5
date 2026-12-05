import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { idbCaptionStorage } from "../lib/caption-storage-idb.ts";
import { videoIndexStore } from "../lib/caption-storage.ts";
import { orpc } from "../lib/rpc-client.ts";
import { App } from "./app.tsx";
import "../styles.css";

async function main() {
  await videoIndexStore.connect(idbCaptionStorage);

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App orpc={orpc} storage={idbCaptionStorage} />
    </StrictMode>,
  );
}

main();
