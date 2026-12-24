import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ order_id: string }> },
) {
  const action = await readAction(
    request,
    toolSchemas.create_refund,
    await params,
  );
  if (!action) return invalidAction();
  const { order_id, amount, reason } = action;
  return Response.json({
    message: `Refund of $${amount} for order ${order_id} is processing`,
    reason,
  });
}
