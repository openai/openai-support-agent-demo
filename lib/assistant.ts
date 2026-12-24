import type {
  ResponseFunctionToolCall,
  ResponseReasoningItem,
  ResponseStreamEvent,
} from "openai/resources/responses/responses";
import type { Annotation } from "@/components/Annotations";
import {
  automaticTools,
  isToolName,
  type ToolParameters,
  toolCallId,
  toolSchemas,
} from "@/config/tools-list";
import { readEvents } from "@/lib/stream";
import { executeTool } from "@/lib/tools/tools-handling";
import useConversationStore from "@/stores/useConversationStore";
import useDataStore from "@/stores/useDataStore";

export interface ChatMessage {
  type: "message";
  role: "user" | "agent";
  id: string;
  content: {
    type: "input_text" | "output_text";
    text: string;
    annotations?: Annotation[];
  }[];
}

export interface ToolCallItem {
  type: "tool_call";
  tool_type: "file_search_call" | "function_call";
  status: "in_progress" | "completed" | "failed" | "approved";
  id: string;
  name?: string;
  parsedArguments?: unknown;
  output?: string;
}

export type Item = ChatMessage | ToolCallItem;

const conversation = useConversationStore.getState;

function updateTool(id: string, changes: Partial<ToolCallItem>) {
  conversation().setChatMessages(
    conversation().chatMessages.map((item) =>
      item.type === "tool_call" && item.id === id
        ? { ...item, ...changes }
        : item,
    ),
  );
}

class VectorStoreConfigurationError extends Error {}

async function runTurn() {
  const response = await fetch("/api/turn_response", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: conversation().conversationItems }),
  });
  if (response.status === 500) {
    const body = await response.json().catch(() => null);
    if (body?.code === "invalid_vector_store_id")
      throw new VectorStoreConfigurationError();
  }
  if (!response.ok || !response.body) throw new Error("Response unavailable");

  const {
    addChatMessage,
    setConversationItems,
    setSuggestedMessage,
    setRecommendedActions,
  } = conversation();
  const { setFAQExtracts, setRelevantArticlesLoading } =
    useDataStore.getState();
  const annotations: Annotation[] = [];
  let text = "";
  let completed = false;
  const reasoning: ResponseReasoningItem[] = [];
  let call: ResponseFunctionToolCall | undefined;

  for await (const raw of readEvents(response.body)) {
    const event: ResponseStreamEvent = raw;
    if (completed) throw new Error("Unexpected event after completion");
    switch (event.type) {
      case "response.output_text.delta":
      case "response.refusal.delta":
      case "response.output_text.annotation.added": {
        if ("delta" in event) text += event.delta;
        else if (event.annotation?.type === "file_citation")
          annotations.push(event.annotation);
        setSuggestedMessage({
          type: "message",
          role: "agent",
          id: event.item_id,
          content: [
            { type: "output_text", text, annotations: [...annotations] },
          ],
        });
        break;
      }
      case "response.output_item.added": {
        const { item } = event;
        if (item.type === "file_search_call" || item.type === "function_call") {
          if (item.type === "file_search_call")
            setRelevantArticlesLoading(true);
          addChatMessage({
            type: "tool_call",
            tool_type: item.type,
            id: item.id ?? crypto.randomUUID(),
            status: "in_progress",
            name: item.type === "function_call" ? item.name : undefined,
          });
        }
        break;
      }
      case "response.output_item.done": {
        const { item } = event;
        if (item.type === "file_search_call") {
          setFAQExtracts(item.results ?? []);
          setRelevantArticlesLoading(false);
          updateTool(item.id, {
            status: item.status === "completed" ? "completed" : "failed",
          });
        }
        if (item.type === "reasoning") {
          // Keep the completed opaque item for the model, separate from the draft.
          const { type, id, summary, encrypted_content, status } = item;
          if (status && status !== "completed")
            throw new Error("Incomplete reasoning item");
          reasoning.push({ type, id, summary, encrypted_content, status });
        }
        if (item.type === "function_call") {
          // The server requests one call per turn (parallel_tool_calls: false).
          if (call || (item.status && item.status !== "completed")) {
            throw new Error("Invalid function call sequence");
          }
          call = item;
        }
        break;
      }
      case "response.completed":
        completed = true;
        break;
      case "response.failed":
      case "response.incomplete":
      case "error":
        throw new Error("Response failed");
    }
  }
  // An item can finish before its response fails. Defer tool execution and
  // history changes until the complete stream has been validated.
  if (!completed || (!call && !text.trim()))
    throw new Error("Incomplete response");
  if (!call) return false;

  const { name, call_id } = call;
  // Reject replayed IDs before a tool can create a second ticket or corrupt history.
  if (
    !toolCallId.safeParse(call_id).success ||
    conversation().conversationItems.some(
      (item) => "call_id" in item && item.call_id === call_id,
    )
  )
    throw new Error("Invalid or repeated tool call ID");
  if (!isToolName(name)) throw new Error("Unknown tool");
  const input: unknown = JSON.parse(call.arguments);
  let parameters: ToolParameters;
  let result: unknown;
  if (automaticTools.has(name)) {
    ({ parameters, result } = await executeTool(name, input));
  } else {
    parameters = toolSchemas[name].parse(input);
    setRecommendedActions([
      ...conversation().recommendedActions.filter((a) => a.name !== name),
      { name, parameters },
    ]);
    result = { status: "pending_approval" };
  }
  const output = JSON.stringify(result);
  if (call.id)
    updateTool(call.id, {
      status: "completed",
      parsedArguments: parameters,
      output,
    });
  setConversationItems([
    ...conversation().conversationItems,
    ...reasoning,
    { type: "function_call", name, call_id, arguments: call.arguments },
    { type: "function_call_output", call_id, output },
  ]);
  return true;
}

export async function processMessages() {
  if (conversation().busy) return;
  useConversationStore.setState({
    busy: true,
    error: null,
    suggestedMessageDone: false,
  });
  try {
    // Serialize tool continuations. Only a human-sent response enters history.
    for (let turn = 0; turn < 8; turn++) {
      conversation().setSuggestedMessage(null);
      if (!(await runTurn())) {
        conversation().setSuggestedMessageDone(true);
        return;
      }
    }
    throw new Error("Too many tool calls");
  } catch (error) {
    useConversationStore.setState({
      suggestedMessage: null,
      error:
        error instanceof VectorStoreConfigurationError
          ? "Invalid VECTOR_STORE_ID. Use the vs_ ID from /init_vs or leave it empty to disable file search, then restart the server."
          : "Could not generate a suggestion. Check your API configuration or try again.",
      chatMessages: conversation().chatMessages.map((item) =>
        item.type === "tool_call" && item.status === "in_progress"
          ? { ...item, status: "failed" }
          : item,
      ),
    });
  } finally {
    useDataStore.getState().setRelevantArticlesLoading(false);
    useConversationStore.setState({ busy: false, agentTyping: false });
  }
}
