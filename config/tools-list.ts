import { z } from "zod";

export const toolCallId = z.string().regex(/^\S+$/);

const id = z.string().regex(/^[\w-]+$/);
const order_id = id.describe("Order ID");
const user_id = id.describe("User ID");
const amount = z.number().positive();
const reason = z.string().trim().min(1);
const issue = {
  user_id,
  details: z.string().trim().min(1),
  order_id: z
    .string()
    .regex(/^(?:[\w-]+|N\/A)$/)
    .describe("Order ID or N/A if unrelated to an order"),
};

// Use the same validation for tool calls, confirmation forms and demo API routes.
export const toolSchemas = {
  get_order: z.strictObject({ order_id }),
  get_order_history: z.strictObject({ user_id }),
  cancel_order: z.strictObject({ order_id }),
  reset_password: z.strictObject({ user_id }),
  send_replacement: z.strictObject({ product_id: id, order_id }),
  create_refund: z.strictObject({ order_id, amount, reason }),
  issue_voucher: z.strictObject({ user_id, amount, reason }),
  create_return: z.strictObject({ order_id, product_ids: z.array(id).min(1) }),
  create_complaint: z.strictObject({
    ...issue,
    type: z.enum([
      "product_quality",
      "order_delay",
      "delivery_issues",
      "other",
    ]),
  }),
  create_ticket: z.strictObject({
    ...issue,
    type: z.enum(["bug_reported", "damaged_product", "other"]),
  }),
  update_info: z.strictObject({
    user_id,
    info: z.strictObject({
      field: z.enum(["email", "phone", "address", "name"]),
      value: z.string().trim().min(1),
    }),
  }),
};

export type ToolName = keyof typeof toolSchemas;
export type ToolParameters = z.infer<(typeof toolSchemas)[ToolName]>;

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(toolSchemas, name);
}

// Only these low-risk demo operations may run without human confirmation.
export const automaticTools = new Set<ToolName>([
  "get_order",
  "get_order_history",
  "create_ticket",
]);
