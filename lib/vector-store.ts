import OpenAI from "openai";
import { z } from "zod";

export const vectorStoreId = z.string().regex(/^vs_[\w-]+$/);
export const id = z.string().regex(/^[\w-]+$/);

export async function vectorRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
  run: (openai: OpenAI, input: T) => Promise<unknown>,
) {
  const data =
    request.method === "GET"
      ? Object.fromEntries(new URL(request.url).searchParams)
      : await request.json().catch(() => null);
  const input = schema.safeParse(data);
  if (!input.success)
    return Response.json(
      { error: "Invalid vector store request" },
      { status: 400 },
    );
  try {
    return Response.json(await run(new OpenAI(), input.data));
  } catch {
    return Response.json(
      { error: "Vector store request failed" },
      { status: 502 },
    );
  }
}
