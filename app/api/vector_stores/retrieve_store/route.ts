import { z } from "zod";
import { vectorRequest, vectorStoreId } from "@/lib/vector-store";

const schema = z.object({ vector_store_id: vectorStoreId });
export function GET(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.retrieve(input.vector_store_id),
  );
}
