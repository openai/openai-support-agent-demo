import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ order_id: string }> },
) {
  const action = await readAction(
    request,
    toolSchemas.send_replacement,
    await params,
  );
  if (!action) return invalidAction();
  const { order_id, product_id } = action;
  return Response.json({
    message: `Replacement for product ${product_id} in order ${order_id} sent successfully`,
  });
}
