import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

export async function POST(request: Request) {
  const action = await readAction(request, toolSchemas.issue_voucher);
  if (!action) return invalidAction();
  const { user_id, amount, reason } = action;
  return Response.json({
    message: `Voucher of $${amount} issued to user ${user_id} for: ${reason}`,
  });
}
