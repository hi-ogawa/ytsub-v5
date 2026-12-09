import { Check, Copy, Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { type AiTask, AI_TASKS, makeAiPrompt } from "../lib/ai-prompt.ts";
import type { CaptionPanelRuntime } from "../lib/caption-panel-runtime.ts";
import type { YouTubeCaptionTrack } from "../lib/youtube.ts";
import { downloadText } from "../utils/download-text.ts";
import { DropdownMenuItem } from "./ui/dropdown-menu.tsx";
import { useTimedState } from "./use-timed-flag.ts";

export function AiPromptCopy({
  runtime,
  tracks,
}: {
  runtime: CaptionPanelRuntime;
  tracks: YouTubeCaptionTrack[];
}) {
  const [selected, setSelected] = useState<AiTask>(AI_TASKS[0].task);
  const [copied, triggerCopied] = useTimedState(1500);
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
    triggerCopied();
  }

  function downloadPrompt() {
    downloadText({
      filename: `zamak-${youtubeId}-prompt-${selected}.txt`,
      text: getPrompt(),
      type: "text/plain",
    });
  }

  return (
    <div>
      <label className="flex items-center gap-1 px-2 pt-1.5 pb-1 text-sm text-muted-foreground">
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
      <div className="flex items-center gap-1 pl-2">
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
        <div className="flex shrink-0">
          <DropdownMenuItem
            title="Copy prompt"
            aria-label="Copy prompt"
            onSelect={(event) => {
              // Stays open so the check mark shows
              event.preventDefault();
              copyPrompt();
            }}
          >
            {copied ? (
              <Check className="size-4 text-green-500" />
            ) : (
              <Copy className="size-4" />
            )}
          </DropdownMenuItem>
          <DropdownMenuItem
            title="Download prompt"
            aria-label="Download prompt"
            onSelect={downloadPrompt}
          >
            <Download className="size-4" />
          </DropdownMenuItem>
        </div>
      </div>
    </div>
  );
}
