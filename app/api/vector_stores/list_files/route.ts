import { z } from "zod";
import { id, vectorRequest, vectorStoreId } from "@/lib/vector-store";

const schema = z.object({ vectorStoreId, after: id.optional() });
export function GET(request: Request) {
  return vectorRequest(request, schema, async (openai, input) => {
    const { data, has_more } = await openai.vectorStores.files.list(
      input.vectorStoreId,
      { after: input.after },
    );
    return { data, has_more, last_id: data.at(-1)?.id ?? null };
  });
}
