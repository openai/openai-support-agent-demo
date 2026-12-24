import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ToolName, ToolParameters } from "@/config/tools-list";
import { processMessages } from "@/lib/assistant";
import { executeTool } from "@/lib/tools/tools-handling";
import useConversationStore from "@/stores/useConversationStore";

export default function Action({
  name,
  functionName,
  parameters,
}: {
  name: string;
  functionName: ToolName;
  parameters: ToolParameters;
}) {
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useConversationStore((s) => s.busy);

  async function confirm(form: FormData) {
    if (busy || loading) return;
    setLoading(true);
    setError(null);
    useConversationStore.setState({ busy: true });
    try {
      const edited = Object.fromEntries(
        Object.entries(parameters).map(([key, value]) => {
          const field = String(form.get(key));
          return [key, typeof value === "string" ? field : JSON.parse(field)];
        }),
      );
      // The proposal already has a pending result. Record the representative's
      // execution separately, including any edits and the actual tool result.
      const call_id = `call_${crypto.randomUUID()}`;
      const { parameters: approved, result } = await executeTool(
        functionName,
        edited,
      );
      const state = useConversationStore.getState();
      const output = JSON.stringify({ status: "approved", result });
      state.setConversationItems([
        ...state.conversationItems,
        {
          type: "function_call",
          name: functionName,
          call_id,
          arguments: JSON.stringify(approved),
        },
        { type: "function_call_output", call_id, output },
      ]);
      // The representative still needs the receipt if drafting the reply fails.
      state.addChatMessage({
        type: "tool_call",
        tool_type: "function_call",
        id: call_id,
        name: functionName,
        status: "approved",
        parsedArguments: approved,
        output,
      });
      state.removeRecommendedAction(functionName);
      setOpen(false);
    } catch {
      setError("Action failed. Check the values and try again.");
      return;
    } finally {
      useConversationStore.setState({ busy: false });
      setLoading(false);
    }
    await processMessages();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!loading) {
          setOpen(next);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          disabled={busy}
          type="button"
          className="bg-black hover:bg-zinc-800 text-white px-3 py-1.5 text-sm rounded-lg cursor-pointer disabled:opacity-50"
        >
          {name}
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            Review the values before confirming this action.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void confirm(new FormData(event.currentTarget));
          }}
        >
          <div className="grid gap-4 py-4">
            {Object.entries(parameters).map(([key, value]) => (
              <div key={key} className="flex gap-2 items-center">
                <Label htmlFor={key} className="w-24">
                  {key}
                </Label>
                <Input
                  id={key}
                  name={key}
                  required
                  defaultValue={
                    typeof value === "string" ? value : JSON.stringify(value)
                  }
                  className="col-span-3"
                />
              </div>
            ))}
          </div>
          {error && (
            <p role="alert" className="text-red-600 text-sm">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={loading || busy}>
              {loading ? <Loader2 className="animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
