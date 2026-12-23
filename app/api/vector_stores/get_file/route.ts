import { z } from "zod";
import { id, vectorRequest } from "@/lib/vector-store";

const schema = z.object({ vectorStoreId: id, fileId: id });
export function GET(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.files.retrieve(input.fileId, {
      vector_store_id: input.vectorStoreId,
    }),
  );
}
