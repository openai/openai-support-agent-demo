import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ user_id: string }> },
) {
  const action = await readAction(
    request,
    toolSchemas.reset_password,
    await params,
  );
  if (!action) return invalidAction();
  const { user_id } = action;
  return Response.json({
    message: `Password reset email sent to user ${user_id}`,
  });
}
