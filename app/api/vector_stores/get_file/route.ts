import { z } from "zod";
import { id, vectorRequest, vectorStoreId } from "@/lib/vector-store";

const schema = z.object({ vectorStoreId, fileId: id });
export function GET(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.files.retrieve(input.fileId, {
      vector_store_id: input.vectorStoreId,
    }),
  );
}
