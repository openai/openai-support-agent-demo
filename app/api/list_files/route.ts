import { listArticles } from "@/lib/articles";

export async function GET(request: Request) {
  const folder = new URL(request.url).searchParams.get("folder");
  try {
    const files = await listArticles(folder);
    if (!files)
      return Response.json({ error: "Invalid folder" }, { status: 400 });
    return Response.json(files);
  } catch {
    return Response.json({ error: "Error fetching files" }, { status: 500 });
  }
}
