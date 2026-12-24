import OpenAI from "openai";
import { z } from "zod";
import { DEVELOPER_PROMPT, MODEL } from "@/config/constants";
import { toolCallId } from "@/config/tools-list";
import { toolsForTurn } from "@/lib/tools/tools";

const turn = z.object({
  messages: z
    .array(
      z.union([
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().min(1),
        }),
        z.object({
          type: z.literal("reasoning"),
          id: z.string().min(1),
          summary: z.array(
            z.object({
              type: z.literal("summary_text"),
              text: z.string(),
            }),
          ),
          encrypted_content: z.string().nullish(),
          status: z.literal("completed").optional(),
        }),
        z.object({
          type: z.literal("function_call"),
          name: z.string(),
          arguments: z.string(),
          call_id: toolCallId,
        }),
        z.object({
          type: z.literal("function_call_output"),
          output: z.string(),
          call_id: toolCallId,
        }),
      ]),
    )
    .min(1)
    .refine((messages) => {
      // The demo requests one tool at a time. Only replay complete, unique pairs.
      const seen = new Set<string>();
      let pending: string | undefined;
      for (const item of messages) {
        if ("type" in item && item.type === "function_call_output") {
          if (item.call_id !== pending) return false;
          pending = undefined;
          continue;
        }
        if (pending !== undefined) return false;
        if ("type" in item && item.type === "function_call") {
          if (seen.has(item.call_id)) return false;
          pending = item.call_id;
          seen.add(pending);
        }
      }
      return pending === undefined;
    }),
});

export async function POST(request: Request) {
  const parsed = turn.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Invalid conversation" }, { status: 400 });

  const tools = toolsForTurn(process.env.VECTOR_STORE_ID);
  if (!tools)
    return Response.json(
      { error: "Invalid VECTOR_STORE_ID", code: "invalid_vector_store_id" },
      { status: 500 },
    );

  try {
    const openai = new OpenAI();
    const events = await openai.responses.create(
      {
        model: MODEL,
        reasoning: { effort: "medium" },
        instructions: DEVELOPER_PROMPT,
        input: parsed.data.messages,
        tools,
        stream: true,
        include: ["file_search_call.results"],
        parallel_tool_calls: false,
      },
      { signal: request.signal },
    );

    // Forward typed SDK events as newline-delimited JSON with backpressure.
    return new Response(events.toReadableStream(), {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json(
      { error: "Could not start the response." },
      { status: 502 },
    );
  }
}
