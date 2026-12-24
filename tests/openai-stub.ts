// Exercise the real SDK, including streaming, multipart uploads and polling.
// Never send test traffic or credentials outside localhost.
import { createServer, type ServerResponse } from "node:http";
import { text as readText } from "node:stream/consumers";
import type {
  ResponseCreateParamsStreaming,
  ResponseFileSearchToolCall,
  ResponseFunctionToolCall,
  ResponseStreamEvent,
} from "openai/resources/responses/responses";

function respond(res: ServerResponse, body: unknown) {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function turn(res: ServerResponse, body: ResponseCreateParamsStreaming) {
  if (
    body.model !== "gpt-6.2-sol" ||
    body.reasoning?.effort !== "medium" ||
    !body.stream ||
    body.parallel_tool_calls ||
    !body.instructions ||
    !Array.isArray(body.input) ||
    !body.tools?.some(
      (t) => t.type === "file_search" && t.vector_store_ids[0] === "vs_test",
    ) ||
    body.tools.some((t) => t.type === "function" && !t.strict)
  ) {
    res.writeHead(400).end();
    return;
  }
  const first = body.input[0];
  const last = body.input.at(-1);
  if (!first || !last) return res.writeHead(400).end();
  const firstPrompt = "content" in first ? first.content : undefined;
  const prompt = "content" in last ? last.content : undefined;

  res.setHeader("Content-Type", "text/event-stream");
  const emit = (
    type: ResponseStreamEvent["type"],
    data: Record<string, unknown> = {},
  ) => res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`);
  const id = `item_${body.input.length}`;
  const text = (delta: string) =>
    emit("response.output_text.delta", { item_id: id, delta });
  const tool = (
    item:
      | ResponseFunctionToolCall
      | Pick<ResponseFileSearchToolCall, "type" | "results">,
  ) => {
    emit("response.output_item.added", {
      item: { ...item, id, status: "in_progress" },
    });
    emit("response.output_item.done", {
      item: { ...item, id, status: "completed" },
    });
  };
  if (
    firstPrompt === "latest order" &&
    (prompt === "latest order" || last.type === "function_call_output")
  ) {
    const [, history, ids, lookup, order] = body.input;
    if (!history) {
      tool({
        type: "function_call",
        call_id: id,
        name: "get_order_history",
        arguments: '{"user_id":"user123"}',
      });
    } else if (
      history.type !== "function_call" ||
      ids?.type !== "function_call_output" ||
      history.call_id !== ids.call_id ||
      typeof ids.output !== "string" ||
      !JSON.parse(ids.output).includes("ORD1007")
    ) {
      text("Missing order history.");
    } else if (!lookup) {
      tool({
        type: "function_call",
        call_id: id,
        name: "get_order",
        arguments: '{"order_id":"ORD1007"}',
      });
    } else if (
      lookup.type === "function_call" &&
      order?.type === "function_call_output" &&
      lookup.call_id === order.call_id &&
      typeof order.output === "string" &&
      JSON.parse(order.output).id === "ORD1007"
    ) {
      text("Found ORD1007.");
    } else {
      text("Missing order details.");
    }
    emit("response.completed");
    return res.end();
  }
  if (
    prompt === "repeat ticket" ||
    (firstPrompt === "repeat ticket" && last.type === "function_call_output")
  ) {
    tool({
      type: "function_call",
      call_id: "call_replayed",
      name: "create_ticket",
      arguments:
        '{"user_id":"u1","order_id":"N/A","type":"other","details":"Help"}',
    });
    emit("response.completed");
    return res.end();
  }
  if (prompt === "reasoning lookup") {
    const context = { type: "reasoning", id: "rs_test", summary: [] };
    emit("response.output_item.added", {
      item: { ...context, status: "in_progress", encrypted_content: "partial" },
    });
    emit("response.output_item.done", {
      item: {
        ...context,
        status: "completed",
        encrypted_content: "opaque-test-data",
      },
    });
    tool({
      type: "function_call",
      call_id: id,
      name: "get_order_history",
      arguments: '{"user_id":"cus_28X44"}',
    });
    emit("response.completed");
    return res.end();
  }
  if (
    last.type === "function_call_output" &&
    firstPrompt === "reasoning lookup"
  ) {
    const [, context, call] = body.input;
    const preserved =
      body.input.length === 4 &&
      context.type === "reasoning" &&
      context.id === "rs_test" &&
      context.encrypted_content === "opaque-test-data" &&
      context.summary?.length === 0 &&
      call.type === "function_call" &&
      call.call_id === last.call_id;
    text(preserved ? "Lookup continued." : "Missing context.");
    emit("response.completed");
    return res.end();
  }
  if (prompt === "interrupt") {
    text("Partial");
    return res.end();
  }
  if (
    prompt === "repeat" ||
    (firstPrompt === "repeat" && last.type === "function_call_output")
  ) {
    tool({
      type: "function_call",
      call_id: id,
      name: "get_order",
      arguments: '{"order_id":"ORD1001"}',
    });
  } else if (prompt === "missing") {
    tool({
      type: "function_call",
      call_id: id,
      name: "get_order",
      arguments: '{"order_id":"missing"}',
    });
  } else if (prompt === "cancel" || prompt === "history") {
    tool({
      type: "function_call",
      call_id: id,
      name: prompt === "cancel" ? "cancel_order" : "get_order_history",
      arguments:
        prompt === "cancel"
          ? '{"order_id":"ORD1001"}'
          : '{"user_id":"cus_28X44"}',
    });
  } else if (prompt === "articles") {
    tool({
      type: "file_search_call",
      results: [
        {
          text: "# Return policy\nReturn by mail.",
          attributes: { type: "faq", filename: "returns" },
          score: 0.97,
        },
        {
          text: "Low relevance",
          attributes: { type: "faq", filename: "other" },
          score: 0.12,
        },
      ],
    });
    text("Return by mail.");
    emit("response.output_text.annotation.added", {
      item_id: id,
      annotation: {
        type: "file_citation",
        file_id: "file_test",
        filename: "returns.md",
      },
    });
  } else if (
    last.type === "function_call_output" &&
    typeof last.output === "string"
  ) {
    const output = JSON.parse(last.output);
    if (output.error === "Order not found") {
      text("Can you check the order ID?");
    } else if (output.status === "approved") {
      text(output.result.message);
    } else if (output.status === "pending_approval") {
      text("Waiting for confirmation.");
    } else {
      text("Your order history is ready.");
    }
  } else if (prompt === "follow up") {
    text(JSON.stringify(body.input));
  } else {
    text("Hello ");
    text("📦");
  }
  emit("response.completed");
  res.end();
}

createServer(async (req, res) => {
  const raw = await readText(req);
  if (req.url === "/health") return res.end("ok");
  if (req.headers.authorization !== "Bearer local-test-only")
    return res.writeHead(401).end();
  if (req.url === "/v1/responses") return turn(res, JSON.parse(raw));
  if (
    req.url === "/v1/files" &&
    raw.includes(".md") &&
    raw.includes("assistants")
  )
    return respond(res, { id: "file_test" });
  if (
    req.url === "/v1/vector_stores" ||
    req.url === "/v1/vector_stores/vs_test"
  )
    return respond(res, { id: "vs_test" });
  if (req.url === "/v1/vector_stores/vs_test/files?after=file_first")
    return respond(res, { data: [{ id: "file_test" }], has_more: false });
  if (req.url === "/v1/vector_stores/vs_test/files") {
    if (req.method === "GET")
      return respond(res, {
        data: [{ id: "file_first" }],
        last_id: "file_first",
        has_more: true,
      });
    return respond(res, { id: JSON.parse(raw).file_id, status: "in_progress" });
  }
  if (req.url === "/v1/vector_stores/vs_test/files/file_test")
    return respond(res, { id: "file_test", status: "completed" });
  res.writeHead(404).end();
}).listen(3124, "127.0.0.1");
