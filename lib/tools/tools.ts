import type { Tool } from "openai/resources/responses/responses";
import { z } from "zod";
import { VECTOR_STORE_ID } from "@/config/constants";
import { toolSchemas } from "@/config/tools-list";

export const tools: Tool[] = Object.entries(toolSchemas).map(
  ([name, schema]) => {
    const { $schema, ...parameters } = z.toJSONSchema(schema);
    return { type: "function", name, parameters, strict: true };
  },
);

if (VECTOR_STORE_ID) {
  tools.push({ type: "file_search", vector_store_ids: [VECTOR_STORE_ID] });
}
