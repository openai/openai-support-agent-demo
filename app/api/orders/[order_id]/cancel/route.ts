import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ order_id: string }> },
) {
  const action = await readAction(
    request,
    toolSchemas.cancel_order,
    await params,
  );
  if (!action) return invalidAction();
  const { order_id } = action;
  return Response.json({ message: `Order ${order_id} cancelled successfully` });
}
