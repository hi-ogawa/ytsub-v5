import { useRef, useState } from "react";
import z from "zod";
import { saveImportVideoInput } from "../lib/caption-session.ts";
import type { CaptionStorage } from "../lib/caption-storage.ts";
import {
  IMPORT_VIDEO_INPUT_SCHEMA,
  type ImportVideoInput,
} from "../lib/video-data.ts";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog.tsx";

interface ImportData {
  video: { youtubeId: string; title: string; [key: string]: unknown };
  captions: unknown[];
  bookmarks?: unknown[];
}

export function ImportDialog({
  storage,
  open,
  onOpenChange,
}: {
  storage: CaptionStorage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ImportData>();
  const [parseError, setParseError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");

  function handleFile(file: File) {
    setParseError("");
    setImportError("");
    setParsed(undefined);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string);
        if (!data.video || !data.captions) {
          setParseError("Invalid format: missing 'video' or 'captions' key.");
          return;
        }
        const video = IMPORT_VIDEO_INPUT_SCHEMA.shape.video.safeParse(
          data.video,
        );
        if (!video.success) {
          setParseError(`Invalid 'video': ${z.prettifyError(video.error)}`);
          return;
        }
        setParsed(data);
      } catch {
        setParseError("Failed to parse JSON.");
      }
    };
    reader.readAsText(file);
  }

  async function onImport() {
    if (!parsed) {
      return;
    }
    setImporting(true);
    setImportError("");
    try {
      await saveImportVideoInput(storage, parsed as ImportVideoInput);
      onOpenChange(false);
      setParsed(undefined);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="import-dialog">
        <DialogTitle>Import Video</DialogTitle>

        <div
          className="mb-4 rounded-lg border-2 border-dashed border-border p-6 text-center text-sm text-muted-foreground"
          onDragOver={(event) => {
            event.preventDefault();
            event.currentTarget.classList.add("border-ring", "bg-highlight-bg");
          }}
          onDragLeave={(event) => {
            event.currentTarget.classList.remove(
              "border-ring",
              "bg-highlight-bg",
            );
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.currentTarget.classList.remove(
              "border-ring",
              "bg-highlight-bg",
            );
            const file = event.dataTransfer.files[0];
            if (file) {
              handleFile(file);
            }
          }}
        >
          <p className="mb-2">
            Drop <code>import.json</code> here or{" "}
            <button
              type="button"
              className="text-accent underline"
              onClick={() => fileRef.current?.click()}
            >
              browse
            </button>
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            className="hidden"
            data-testid="file-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                handleFile(file);
              }
            }}
          />
        </div>

        {parseError && (
          <p className="mb-4 text-sm whitespace-pre-line text-destructive">
            {parseError}
          </p>
        )}

        {parsed && (
          <div className="mb-4 rounded border border-border bg-muted p-3 text-sm">
            <p className="font-medium">{parsed.video.title}</p>
            <p className="text-muted-foreground">
              {parsed.captions.length} captions, {parsed.bookmarks?.length ?? 0}{" "}
              bookmarks
            </p>
          </div>
        )}

        {importError && (
          <p className="mb-4 text-sm text-destructive">
            Import failed: {importError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="rounded px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!parsed || importing}
            className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
            onClick={onImport}
          >
            {importing ? "Importing..." : "Import"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
