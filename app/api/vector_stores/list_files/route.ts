import { z } from "zod";
import { id, vectorRequest } from "@/lib/vector-store";

const schema = z.object({ vectorStoreId: id });
export function GET(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.files.list(input.vectorStoreId),
  );
}
