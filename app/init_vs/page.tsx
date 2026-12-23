"use client";
import { Copy } from "lucide-react";
import { useState } from "react";
import { initializeStore } from "@/lib/initialize";

export default function InitVS() {
  const [loading, setLoading] = useState(false);
  const [vectorStoreId, setVectorStoreId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<boolean>(false);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const handleInitialize = async () => {
    setLoading(true);
    setSuccess(false);
    setError(null);
    try {
      setVectorStoreId(await initializeStore(setStatus));
      setSuccess(true);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Initialization failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen w-full bg-white flex flex-col items-center pt-16 md:pt-32">
      <div className="flex flex-col gap-4 max-w-lg">
        <div className="text-2xl font-bold">Initialize the Vector Store</div>
        <div className="text-sm text-zinc-500 space-y-2">
          <p>
            To enable file search, load the knowledge base into a vector store.
            This vector store will be used by the File Search tool to search for
            relevant content that can help answer the user query.
          </p>
          <p>
            When you click on the button below, the content contained in the{" "}
            <span className="font-mono bg-zinc-100 rounded-md p-1">
              /public/knowledge_base
            </span>{" "}
            and{" "}
            <span className="font-mono bg-zinc-100 rounded-md p-1">
              /public/faq
            </span>{" "}
            folders will be loaded into a vector store.
          </p>
          <p>
            Feel free to update these articles with your own content. If you
            change the folder names, make sure to update the reference to the
            folders in config/articles.ts. After you make changes, you can
            re-initialize the vector store to load the new content.
          </p>
          <p>
            Once the content is loaded, you will see the newly created vector
            store&apos;s ID below. Set{" "}
            <span className="font-mono bg-zinc-100 rounded-md p-1">
              VECTOR_STORE_ID
            </span>{" "}
            to that ID in .env.local and restart the server.
          </p>
        </div>
        <div className="flex">
          {!loading ? (
            <button
              type="button"
              className="bg-black text-white text-sm font-medium py-2 px-4 rounded-lg hover:bg-zinc-800 cursor-pointer"
              onClick={handleInitialize}
            >
              Initialize vector store
            </button>
          ) : (
            <div className="text-sm text-zinc-500 animate-pulse">{status}</div>
          )}
        </div>
      </div>
      <div className="mt-6 text-left w-full max-w-lg">
        {error && (
          <div role="alert" className="text-red-500 text-sm">
            {error}
          </div>
        )}
        {success && !error && (
          <div className="text-zinc-600 text-sm">
            Knowledge base updated successfully.
            <div className="flex items-center gap-2 mt-4">
              <div className="text-zinc-900">Vector Store ID:</div>
              <div className="font-mono text-sm p-1 bg-zinc-100 rounded-md">
                {vectorStoreId ?? ""}
              </div>
              <button
                type="button"
                aria-label="Copy vector store ID"
                onClick={() => copyToClipboard(vectorStoreId ?? "")}
              >
                <Copy
                  size={16}
                  className="cursor-pointer text-zinc-400 hover:text-zinc-600 transition-all duration-100"
                />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
