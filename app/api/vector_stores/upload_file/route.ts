import { createReadStream } from "node:fs";
import OpenAI from "openai";
import { articlePath } from "@/lib/articles";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  try {
    const file = await articlePath(body?.filePath);
    if (!file) {
      return Response.json({ error: "Invalid article" }, { status: 400 });
    }
    const openai = new OpenAI();
    const result = await openai.files.create({
      file: createReadStream(file),
      purpose: "assistants",
    });
    return Response.json(result);
  } catch {
    return Response.json({ error: "Error uploading file" }, { status: 500 });
  }
}
