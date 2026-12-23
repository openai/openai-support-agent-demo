"use client";

import { type Item, processMessages } from "@/lib/assistant";
import useConversationStore from "@/stores/useConversationStore";
import Chat from "./Chat";

export default function UserView() {
  const { chatMessages, addConversationItem, addChatMessage } =
    useConversationStore();

  const handleSendMessage = async (message: string) => {
    if (!message.trim()) return;

    const userItem: Item = {
      type: "message",
      id: crypto.randomUUID(),
      role: "user" as const,
      content: [{ type: "input_text", text: message.trim() }],
    };
    const userMessage = {
      role: "user" as const,
      content: message.trim(),
    };

    try {
      addConversationItem(userMessage);
      addChatMessage(userItem);
      await processMessages();
    } catch (error) {
      console.error("Error processing message:", error);
    }
  };

  return (
    <div className="flex-1 w-full bg-white rounded-lg p-4 overflow-hidden">
      <Chat
        items={chatMessages}
        view="user"
        onSendMessage={handleSendMessage}
      />
    </div>
  );
}
