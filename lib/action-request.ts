import type { z } from "zod";

// Path IDs belong to the route. A JSON body must not supply a second target.
export async function readAction<T>(
  request: Request,
  schema: z.ZodType<T>,
  params: Record<string, string> = {},
) {
  const body: unknown =
    request.body === null ? {} : await request.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(params).some((key) => Object.hasOwn(body, key))
  )
    return null;
  const result = schema.safeParse({ ...body, ...params });
  return result.success ? result.data : null;
}

export function invalidAction() {
  return Response.json({ error: "Invalid action parameters" }, { status: 400 });
}
