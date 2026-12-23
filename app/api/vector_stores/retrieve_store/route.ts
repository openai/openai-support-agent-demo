import { z } from "zod";
import { id, vectorRequest } from "@/lib/vector-store";

const schema = z.object({ vector_store_id: id });
export function GET(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.retrieve(input.vector_store_id),
  );
}
