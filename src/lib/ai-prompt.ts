import type { ImportVideoInput } from "./video-data.ts";
import {
  type YouTubeCaptionTrack,
  getTrackSourceFromVssId,
  getLangCodeFromVssId,
} from "./youtube.ts";

/**
 * `pages` are the skill pages a task reads in a chat, relative to `skills/zamak/`.
 * Some chat apps fetch only URLs written out in the prompt, so they can't follow
 * the skill's own links.
 */
export const AI_TASKS = [
  {
    label: "Add bookmarks",
    task: "add-bookmarks",
    pages: [
      "SKILL.md",
      "references/tasks/add-bookmarks.md",
      "references/vocab-fields.md",
    ],
  },
  {
    label: "Fill bookmarks",
    task: "fill-bookmarks",
    pages: [
      "SKILL.md",
      "references/tasks/fill-bookmarks.md",
      "references/vocab-fields.md",
    ],
  },
  {
    label: "Fix captions",
    task: "fix-captions",
    pages: ["SKILL.md", "references/tasks/fix-captions.md"],
  },
] as const;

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
  const { label, pages } = AI_TASKS.find((t) => t.task === task)!;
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

Read the Zamak skill and run its "${label}" task on the data below. The task reads these pages of the skill:

${pages.map((page) => `- ${SKILL_URL}/${page}`).join("\n")}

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
