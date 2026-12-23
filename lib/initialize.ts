import { KB_FOLDERS } from "../config/articles.ts";

async function post(path: string, body: object) {
  const response = await fetch(`/api/vector_stores/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Failed to ${path.replaceAll("_", " ")}.`);
  return response.json();
}

export async function initializeStore(setStatus: (status: string) => void) {
  setStatus("Fetching files...");
  const articles = [];
  for (const folder of KB_FOLDERS) {
    const response = await fetch(`/api/list_files?folder=${folder}`);
    if (!response.ok) throw new Error(`Failed to load ${folder}.`);
    for (const file of await response.json()) {
      articles.push({
        type: folder,
        filename: file.slice(0, -3),
        filepath: `/public/${folder}/${file}`,
      });
    }
  }
  if (!articles.length) throw new Error("No articles found.");
  setStatus("Creating vector store...");
  const { id } = await post("create_store", { name: "CS Knowledge Base" });
  for (const [index, article] of articles.entries()) {
    setStatus(
      `Uploading ${index + 1} of ${articles.length}: ${article.filename}...`,
    );
    const file = await post("upload_file", { filePath: article.filepath });
    const result = await post("add_file", {
      vectorStoreId: id,
      fileId: file.id,
      attributes: article,
    });
    if (result.status !== "completed")
      throw new Error(`Failed to index ${article.filename}.`);
  }
  return id as string;
}
