import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ order_id: string }> },
) {
  const action = await readAction(
    request,
    toolSchemas.create_return,
    await params,
  );
  if (!action) return invalidAction();
  const { order_id, product_ids } = action;
  return Response.json({
    message: `Return initiated for order ${order_id}`,
    product_ids,
  });
}
