import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { BookOpenText, ChevronRight, Clock, Zap } from "lucide-react";
import React from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { refractor } from "refractor/core";
import json from "refractor/json";
import { automaticTools, isToolName } from "@/config/tools-list";
import type { ToolCallItem } from "@/lib/assistant";

refractor.register(json);

function JsonBlock({ value }: { value: unknown }) {
  const tree = refractor.highlight(JSON.stringify(value, null, 2), "json");
  return (
    <pre className="py-2">
      <code className="language-json">
        {toJsxRuntime(tree, { Fragment, jsx, jsxs })}
      </code>
    </pre>
  );
}

interface ToolCallProps {
  toolCall: ToolCallItem;
}

function FunctionCall({ toolCall }: ToolCallProps) {
  const [showDetails, setShowDetails] = React.useState(false);
  const toggleShowDetails = () => {
    setShowDetails(!showDetails);
  };

  const formatName = (name: string) => {
    return name.replace(/_/g, " ").replace("-", " ");
  };

  return (
    <div className="w-full mb-4">
      <button
        type="button"
        aria-expanded={showDetails}
        className="flex gap-1 items-center justify-end w-full px-4 text-[#ED6A5E]  cursor-pointer"
        onClick={toggleShowDetails}
      >
        <div className="flex gap-2 items-center">
          <Zap size={16} />
          <div className="text-sm font-medium">
            {toolCall.status === "failed"
              ? "Tool failed"
              : toolCall.name &&
                  isToolName(toolCall.name) &&
                  !automaticTools.has(toolCall.name)
                ? `Suggested ${formatName(toolCall.name || "")}`
                : toolCall.status === "completed"
                  ? `Called ${formatName(toolCall.name || "")}`
                  : `Calling ${formatName(toolCall.name || "")}...`}
          </div>
        </div>

        <div
          className={`transform transition-transform duration-300 ${
            showDetails ? "rotate-90" : "rotate-0"
          }`}
        >
          <ChevronRight size={16} />
        </div>
      </button>
      {showDetails && (
        <div className="bg-[#fafafa] rounded-xl p-2 mx-2 md:ml-24 mt-4 mb-2">
          <div className="max-h-96 overflow-y-scroll text-xs border-b mx-6 p-2">
            <JsonBlock value={toolCall.parsedArguments ?? {}} />
          </div>
          <div className="max-h-96 overflow-y-scroll mx-6 p-2 text-xs">
            {toolCall.output ? (
              <JsonBlock value={JSON.parse(toolCall.output)} />
            ) : toolCall.status === "failed" ? (
              <div>No result available.</div>
            ) : (
              <div className="text-zinc-500 flex items-center gap-2 py-2">
                <Clock size={16} /> Waiting for result...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FileSearchCall({ toolCall }: ToolCallProps) {
  return (
    <div className="flex gap-2 items-center text-[#ED6A5E] justify-end w-full mb-4 mr-2">
      <BookOpenText size={16} />
      <div className="text-sm font-medium mb-0.5">
        {toolCall.status === "completed"
          ? "Searched files"
          : toolCall.status === "failed"
            ? "Search failed"
            : "Searching files..."}
      </div>
    </div>
  );
}

export default function ToolCall({ toolCall }: ToolCallProps) {
  return (
    <div className="flex justify-start pt-2">
      {(() => {
        switch (toolCall.tool_type) {
          case "function_call":
            return <FunctionCall toolCall={toolCall} />;
          case "file_search_call":
            return <FileSearchCall toolCall={toolCall} />;
          default:
            return null;
        }
      })()}
    </div>
  );
}
