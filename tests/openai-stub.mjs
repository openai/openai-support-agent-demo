// Exercise the real SDK, including streaming, multipart uploads and polling.
// Never send test traffic or credentials outside localhost.
import { createServer } from "node:http";

function respond(res, body) {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function turn(res, body) {
  if (
    body.model !== "gpt-6.2-sol" ||
    body.reasoning?.effort !== "medium" ||
    !body.stream ||
    body.parallel_tool_calls ||
    !body.instructions ||
    !body.tools.some(
      (t) => t.type === "file_search" && t.vector_store_ids[0] === "vs_test",
    ) ||
    body.tools.some((t) => t.type === "function" && !t.strict)
  ) {
    res.writeHead(400).end();
    return;
  }
  res.setHeader("Content-Type", "text/event-stream");
  const emit = (type, data = {}) =>
    res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`);
  const last = body.input.at(-1);
  const prompt = last.content;
  const id = `item_${body.input.length}`;
  const text = (delta) =>
    emit("response.output_text.delta", { item_id: id, delta });
  const tool = (item) => {
    emit("response.output_item.added", {
      item: { ...item, id, status: "in_progress" },
    });
    emit("response.output_item.done", {
      item: { ...item, id, status: "completed" },
    });
  };
  if (
    body.input[0].content === "latest order" &&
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
      history.call_id !== ids?.call_id ||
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
      lookup.call_id === order?.call_id &&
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
    (body.input[0].content === "repeat ticket" &&
      last.type === "function_call_output")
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
    body.input[0].content === "reasoning lookup"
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
    (body.input[0].content === "repeat" && last.type === "function_call_output")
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
    JSON.parse(last.output).error === "Order not found"
  ) {
    text("Can you check the order ID?");
  } else if (last.type === "function_call_output") {
    text(
      last.output.includes("ORD1001")
        ? "Your order history is ready."
        : "Waiting for confirmation.",
    );
  } else if (last.role === "assistant") {
    text(JSON.parse(prompt).result.message);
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
  const chunks = [];
  for await (const part of req) chunks.push(part);
  const raw = Buffer.concat(chunks).toString();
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
  if (req.url === "/v1/vector_stores/vs_test/files") {
    if (req.method === "GET")
      return respond(res, { data: [], has_more: false });
    return respond(res, { id: JSON.parse(raw).file_id, status: "in_progress" });
  }
  if (req.url === "/v1/vector_stores/vs_test/files/file_test")
    return respond(res, { id: "file_test", status: "completed" });
  res.writeHead(404).end();
}).listen(3124, "127.0.0.1");
