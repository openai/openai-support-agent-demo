import { lstat, readdir } from "node:fs/promises";
import path from "node:path";
import { KB_FOLDERS } from "../config/articles.ts";

// Never resolve a caller-supplied path. Only expose regular Markdown files
// from the two directories shipped with the demo.
export async function listArticles(folder: unknown, root = process.cwd()) {
  const name = KB_FOLDERS.find((candidate) => candidate === folder);
  if (!name) return null;

  const directory = path.join(root, "public", name);
  if (!(await lstat(directory)).isDirectory()) return null;
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && /^[\w-]+\.md$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

export async function articlePath(filePath: unknown, root = process.cwd()) {
  if (typeof filePath !== "string") return null;
  const [, folder, file] = /^\/public\/([^/]+)\/([^/]+)$/.exec(filePath) ?? [];
  if (!folder || !(await listArticles(folder, root))?.includes(file))
    return null;
  return path.join(root, "public", folder, file);
}
