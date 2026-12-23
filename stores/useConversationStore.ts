import type { ResponseInputItem } from "openai/resources/responses/responses";
import { create } from "zustand";
import { INITIAL_MESSAGE } from "@/config/constants";
import { DEFAULT_ACTION } from "@/config/demoData";
import type { ToolName, ToolParameters } from "@/config/tools-list";
import type { ChatMessage, Item } from "@/lib/assistant";

export interface Action {
  name: ToolName;
  parameters: ToolParameters;
}

interface ConversationState {
  // Items displayed in the chat
  chatMessages: Item[];
  // Items sent to the Responses API
  conversationItems: ResponseInputItem[];

  busy: boolean;
  error: string | null;

  // Actions suggested by the assistant to the human agent
  recommendedActions: Action[];
  // Message suggested by the assistant to the human agent
  suggestedMessage: ChatMessage | null;
  suggestedMessageDone: boolean;
  composerText: string;
  setComposerText: (text: string) => void;

  userTyping: boolean;
  setUserTyping: (typing: boolean) => void;

  agentTyping: boolean;
  setAgentTyping: (typing: boolean) => void;

  setChatMessages: (items: Item[]) => void;
  setConversationItems: (messages: ResponseInputItem[]) => void;
  addChatMessage: (item: Item) => void;
  addConversationItem: (message: ResponseInputItem) => void;
  setRecommendedActions: (actions: Action[]) => void;
  setSuggestedMessage: (message: ChatMessage | null) => void;
  setSuggestedMessageDone: (done: boolean) => void;
  removeRecommendedAction: (actionName: string) => void;
}

const useConversationStore = create<ConversationState>((set) => ({
  chatMessages: [
    {
      type: "message",
      role: "agent",
      id: "welcome",
      content: [{ type: "output_text", text: INITIAL_MESSAGE }],
    },
  ],
  conversationItems: [],
  busy: false,
  error: null,
  recommendedActions: [DEFAULT_ACTION],
  suggestedMessage: null,
  suggestedMessageDone: false,
  userTyping: false,
  agentTyping: false,
  composerText: "",
  setUserTyping: (typing) => set({ userTyping: typing }),
  setAgentTyping: (typing) => set({ agentTyping: typing }),
  setComposerText: (text) => set({ composerText: text }),
  setChatMessages: (items) => set({ chatMessages: items }),
  setConversationItems: (messages) => set({ conversationItems: messages }),
  addChatMessage: (item) =>
    set((state) => ({ chatMessages: [...state.chatMessages, item] })),
  addConversationItem: (message) =>
    set((state) => ({
      conversationItems: [...state.conversationItems, message],
    })),
  setRecommendedActions: (actions) => set({ recommendedActions: actions }),
  setSuggestedMessage: (message) => set({ suggestedMessage: message }),
  setSuggestedMessageDone: (done) => set({ suggestedMessageDone: done }),
  removeRecommendedAction: (actionName) =>
    set((state) => ({
      recommendedActions: state.recommendedActions.filter(
        (a) => a.name !== actionName,
      ),
    })),
}));

export default useConversationStore;
