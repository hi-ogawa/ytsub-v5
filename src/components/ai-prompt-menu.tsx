import { Check, Copy, Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { type AiTask, AI_TASKS, makeAiPrompt } from "../lib/ai-prompt.ts";
import type { CaptionPanelRuntime } from "../lib/caption-panel-runtime.ts";
import type { YouTubeCaptionTrack } from "../lib/youtube.ts";
import { downloadText } from "../utils/download-text.ts";

export function AiPromptCopy({
  runtime,
  tracks,
}: {
  runtime: CaptionPanelRuntime;
  tracks: YouTubeCaptionTrack[];
}) {
  const [selected, setSelected] = useState<AiTask>(AI_TASKS[0].task);
  const [copied, setCopied] = useState(false);
  const { youtubeId } = runtime;

  function getPrompt() {
    return makeAiPrompt({
      task: selected,
      data: runtime.toImportVideoInput(),
      tracks,
    });
  }

  function copyPrompt() {
    navigator.clipboard.writeText(getPrompt());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function downloadPrompt() {
    downloadText({
      filename: `zamak-${youtubeId}-prompt-${selected}.txt`,
      text: getPrompt(),
      type: "text/plain",
    });
  }

  return (
    <div className="px-2 py-1.5">
      <label className="mb-1 block text-sm text-muted-foreground flex items-center gap-1">
        AI prompt{" "}
        <a
          href="https://github.com/hi-ogawa/ytsub-v5/blob/main/skills/zamak/SKILL.md"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex align-middle text-muted-foreground/70 hover:text-foreground"
          title="How to use AI prompts"
        >
          <ExternalLink className="size-3.5" />
        </a>
      </label>
      <div className="flex gap-1">
        <select
          className="min-w-0 flex-1 rounded border bg-background px-1 py-0.5 text-sm"
          value={selected}
          onChange={(event) => setSelected(event.target.value as AiTask)}
        >
          {AI_TASKS.map((p) => (
            <option key={p.task} value={p.task}>
              {p.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
          title="Copy prompt"
          onClick={copyPrompt}
        >
          {copied ? (
            <Check className="size-4 text-green-500" />
          ) : (
            <Copy className="size-4" />
          )}
        </button>
        <button
          type="button"
          className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
          title="Download prompt"
          onClick={downloadPrompt}
        >
          <Download className="size-4" />
        </button>
      </div>
    </div>
  );
}
