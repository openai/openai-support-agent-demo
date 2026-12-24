import { functionsMap } from "@/config/functions";
import {
  type ToolName,
  type ToolParameters,
  toolSchemas,
} from "@/config/tools-list";

export async function executeTool(name: ToolName, input: unknown) {
  const parameters = toolSchemas[name].parse(input);
  // The schema and handler share the same key. TS loses the correlation
  // when indexing the two maps with a union of tool names.
  const handler = functionsMap[name] as (
    args: ToolParameters,
  ) => Promise<unknown>;
  return { parameters, result: await handler(parameters) };
}
