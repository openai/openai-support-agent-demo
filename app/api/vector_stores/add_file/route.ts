import { z } from "zod";
import { id, vectorRequest, vectorStoreId } from "@/lib/vector-store";

const schema = z.object({
  vectorStoreId,
  fileId: id,
  attributes: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
});
export function POST(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.files.createAndPoll(input.vectorStoreId, {
      file_id: input.fileId,
      attributes: input.attributes,
    }),
  );
}
