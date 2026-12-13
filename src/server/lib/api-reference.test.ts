import { os } from "@orpc/server";
import { expect, test } from "vitest";
import z from "zod";
import { formatApiReference } from "./api-reference.ts";

test("formatApiReference", () => {
  const handler = () => undefined;
  const router = os.router({
    items: {
      ping: os.route({ description: "Takes no input." }).handler(handler),
      getItem: os
        .route({ description: "Returns the item." })
        .input(z.object({ id: z.string() }))
        .handler(handler),
      listItems: os
        .input(
          z.object({
            filter: z.object({
              kind: z.enum(["book", "video"]),
              tags: z.array(z.string()).optional(),
            }),
            cursor: z.object({ createdAt: z.string(), rowid: z.number() }),
            limit: z.number().int().optional().default(100),
          }),
        )
        .handler(handler),
    },
    users: {
      updateUser: os
        .route({ description: "Changes the given fields." })
        .input(
          z.object({
            id: z.number().int(),
            active: z.boolean(),
            emails: z.array(
              z.object({
                address: z.string(),
                primary: z.boolean().optional(),
              }),
            ),
          }),
        )
        .handler(handler),
    },
  });
  expect(formatApiReference(router)).toMatchInlineSnapshot(`
    "# Zamak Server API Reference

    Each procedure is a POST to \`/api/<procedure>\` with its input wrapped in \`json\`, and its result comes back wrapped in \`json\` too. Every procedure but the \`auth/\` ones needs a signed-in user. An input is shown as a TypeScript type.

    ## items

    \`\`\`ts
    items/ping
    \`\`\`

    Takes no input.

    \`\`\`ts
    items/getItem { id: string }
    \`\`\`

    Returns the item.

    \`\`\`ts
    items/listItems {
      filter: { kind: "book" | "video"; tags?: string[] };
      cursor: { createdAt: string; rowid: number };
      limit?: number;
    }
    \`\`\`

    ## users

    \`\`\`ts
    users/updateUser {
      id: number;
      active: boolean;
      emails: { address: string; primary?: boolean }[];
    }
    \`\`\`

    Changes the given fields.
    "
  `);
});
