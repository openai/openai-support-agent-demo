import { z } from "zod";
import { vectorRequest } from "@/lib/vector-store";

const schema = z.object({ name: z.string().trim().min(1) });
export function POST(request: Request) {
  return vectorRequest(request, schema, (openai, input) =>
    openai.vectorStores.create(input),
  );
}
