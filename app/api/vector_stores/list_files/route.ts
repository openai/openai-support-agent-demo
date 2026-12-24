import { z } from "zod";
import { vectorRequest, vectorStoreId } from "@/lib/vector-store";

const schema = z.object({ vectorStoreId });
export function GET(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.files.list(input.vectorStoreId),
  );
}
