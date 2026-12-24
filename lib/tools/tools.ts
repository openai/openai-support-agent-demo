import type { Tool } from "openai/resources/responses/responses";
import { z } from "zod";
import { toolSchemas } from "../../config/tools-list.ts";
import { vectorStoreId } from "../vector-store.ts";

const functions: Tool[] = Object.entries(toolSchemas).map(([name, schema]) => {
  const { $schema, ...parameters } = z.toJSONSchema(schema);
  return { type: "function", name, parameters, strict: true };
});

export function toolsForTurn(storeId: string | undefined): Tool[] | null {
  if (!storeId) return functions;
  if (!vectorStoreId.safeParse(storeId).success) return null;
  return [...functions, { type: "file_search", vector_store_ids: [storeId] }];
}
