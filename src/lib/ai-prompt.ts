import type { ImportVideoInput } from "./video-data.ts";
import {
  type YouTubeCaptionTrack,
  getTrackSourceFromVssId,
  getLangCodeFromVssId,
} from "./youtube.ts";

export const AI_TASKS = [
  { label: "Add bookmarks", task: "add-bookmarks" },
  { label: "Fill bookmarks", task: "fill-bookmarks" },
  { label: "Fix captions", task: "fix-captions" },
] as const;

/**
 * Every page of the skill, relative to `skills/zamak/`. Some chat apps fetch
 * only URLs written out in the prompt, so they can't follow the skill's own links.
 */
const SKILL_PAGES = Object.keys(
  // Vite compiles a glob passed straight to Object.keys into its paths alone,
  // so no page is imported or bundled
  import.meta.glob("/skills/zamak/**/*.md", { query: "?raw" }),
).map((path) => path.slice("/skills/zamak/".length));

const SKILL_URL =
  "https://raw.githubusercontent.com/hi-ogawa/ytsub-v5/main/skills/zamak";

export type AiTask = (typeof AI_TASKS)[number]["task"];

/**
 * Every task's prompt carries the same data, the video as Export video data writes
 * it, so only the task's name differs.
 */
export function makeAiPrompt({
  task,
  data,
  tracks,
}: {
  task: AiTask;
  data: ImportVideoInput;
  tracks: YouTubeCaptionTrack[];
}): string {
  const label = AI_TASKS.find((t) => t.task === task)!.label;
  const { editedAt: _, ...video } = data.video;
  const vssIds = new Set([
    video.vssId1,
    video.vssId2,
    ...tracks.map((t) => t.vssId),
  ]);
  const trackSummaries = [...vssIds].map((vssId) => ({
    vssId,
    language: getLangCodeFromVssId(vssId),
    source: getTrackSourceFromVssId(vssId),
  }));
  return `\
# Zamak Task: ${label}

Read the Zamak skill and run its "${label}" task on the data below. The skill has these pages:

${SKILL_PAGES.map((page) => `- ${SKILL_URL}/${page}`).join("\n")}

## Video

\`\`\`json
${JSON.stringify(video)}
\`\`\`

## Caption Tracks

\`\`\`jsonl
${formatJsonLines(trackSummaries)}
\`\`\`

## Bookmarks

\`\`\`jsonl
${formatJsonLines(data.bookmarks ?? [])}
\`\`\`

## Captions

\`\`\`jsonl
${formatJsonLines(data.captions)}
\`\`\`
`;
}

function formatJsonLines(items: object[]): string {
  return items.map((item) => JSON.stringify(item)).join("\n");
}
