import { toolSchemas } from "@/config/tools-list";
import { invalidAction, readAction } from "@/lib/action-request";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ user_id: string }> },
) {
  const action = await readAction(
    request,
    toolSchemas.update_info,
    await params,
  );
  if (!action) return invalidAction();
  const { user_id, info } = action;
  return Response.json({
    message: `User ${user_id} info updated`,
    updatedField: info.field,
    newValue: info.value,
  });
}
