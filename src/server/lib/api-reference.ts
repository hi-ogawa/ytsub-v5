import { type AnyRouter, traverseContractProcedures } from "@orpc/server";
import z from "zod";

type JsonSchema = z.core.JSONSchema.BaseSchema;

/** Lines longer than this break an object's fields onto their own lines */
const MAX_WIDTH = 80;

const HEADER = `\
# Zamak Server API Reference

Each procedure is a POST to \`/api/<procedure>\` with its input wrapped in \`json\`, and its result comes back wrapped in \`json\` too. Every procedure but the \`auth/\` ones needs a signed-in user. An input is shown as a TypeScript type, where \`?\` marks an optional field and \`=\` its default.`;

/**
 * Render every procedure in the router as Markdown, with its path, its input,
 * and its description
 */
export function formatApiReference(router: AnyRouter): string {
  const sections = [HEADER];
  let group: string | undefined;
  traverseContractProcedures({ router, path: [] }, ({ contract, path }) => {
    if (path[0] !== group) {
      group = path[0];
      sections.push(`## ${group}`);
    }
    const { inputSchema, route } = contract["~orpc"];
    const name = path.join("/");
    const signature = inputSchema
      ? `${name} ${formatType({
          schema: z.toJSONSchema(inputSchema as z.ZodType, {
            io: "input",
            unrepresentable: "any",
          }),
          indent: 0,
          column: name.length + 1,
        })}`
      : name;
    const block = ["```ts", signature, "```"].join("\n");
    sections.push([block, route.description].join("\n\n").trim());
  });
  return sections.join("\n\n") + "\n";
}

/**
 * Render a JSON Schema as a TypeScript type, starting at `column` on a line
 * indented by `indent`
 */
function formatType({
  schema,
  indent,
  column,
}: {
  schema: JsonSchema;
  indent: number;
  column: number;
}): string {
  if (schema.anyOf) {
    return schema.anyOf
      .map((option) => formatType({ schema: option, indent, column }))
      .join(" | ");
  }
  if (schema.enum) {
    return schema.enum.map((value) => JSON.stringify(value)).join(" | ");
  }
  if (schema.const !== undefined) {
    return JSON.stringify(schema.const);
  }
  switch (schema.type) {
    case "object": {
      return formatObject({ schema, indent, column });
    }
    case "array": {
      const items = formatType({
        schema: schema.items as JsonSchema,
        indent,
        column,
      });
      return items.includes(" | ") ? `(${items})[]` : `${items}[]`;
    }
    case "integer":
    case "number": {
      return "number";
    }
    case "string":
    case "boolean":
    case "null": {
      return schema.type;
    }
    default: {
      return "unknown";
    }
  }
}

function formatObject({
  schema,
  indent,
  column,
}: {
  schema: JsonSchema;
  indent: number;
  column: number;
}) {
  const properties = Object.entries(schema.properties ?? {});
  if (properties.length === 0) {
    return "{}";
  }
  const required = new Set(schema.required);
  const formatFields = (fieldIndent: number, fieldColumn: number) =>
    properties.map(([key, property]) => {
      const field = property as JsonSchema;
      const head = `${key}${required.has(key) ? "" : "?"}: `;
      const type = formatType({
        schema: field,
        indent: fieldIndent,
        column: fieldColumn + head.length,
      });
      const fallback =
        field.default === undefined
          ? ""
          : ` = ${JSON.stringify(field.default)}`;
      return `${head}${type}${fallback}`;
    });
  const inline = `{ ${formatFields(indent, column + 2).join("; ")} }`;
  if (column + inline.length <= MAX_WIDTH && !inline.includes("\n")) {
    return inline;
  }
  const fieldIndent = indent + 2;
  const lines = formatFields(fieldIndent, fieldIndent).map(
    (field) => `${" ".repeat(fieldIndent)}${field};`,
  );
  return `{\n${lines.join("\n")}\n${" ".repeat(indent)}}`;
}
