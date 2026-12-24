import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

const schema = toolSchemas.create_ticket.partial({ order_id: true });
export async function POST(request: Request) {
  const action = await readAction(request, schema);
  if (!action) return invalidAction();
  const { user_id, type, details, order_id } = action;
  return Response.json({
    message: `Ticket created for user ${user_id}`,
    type,
    details,
    order_id,
  });
}
