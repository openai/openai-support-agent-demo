import type { z } from "zod";
import type { ToolName, toolSchemas } from "./tools-list";

async function request(path: string, body?: object) {
  const response = await fetch(
    path,
    body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  // A missing order is a tool result the model can explain to the customer.
  if (!response.ok && !(body === undefined && response.status === 404))
    throw new Error("The action could not be completed.");
  return response.json() as Promise<unknown>;
}

type Handlers = {
  [K in ToolName]: (args: z.infer<(typeof toolSchemas)[K]>) => Promise<unknown>;
};

export const functionsMap: Handlers = {
  get_order: ({ order_id }) => request(`/api/orders/${order_id}`),
  get_order_history: ({ user_id }) =>
    request(`/api/users/${user_id}/order_history`),
  cancel_order: ({ order_id }) => request(`/api/orders/${order_id}/cancel`, {}),
  reset_password: ({ user_id }) =>
    request(`/api/users/${user_id}/reset_password`, {}),
  send_replacement: ({ order_id, product_id }) =>
    request(`/api/orders/${order_id}/send_replacement`, { product_id }),
  create_refund: ({ order_id, amount, reason }) =>
    request(`/api/orders/${order_id}/create_refund`, { amount, reason }),
  issue_voucher: (params) => request("/api/vouchers/create", params),
  create_return: ({ order_id, product_ids }) =>
    request(`/api/orders/${order_id}/create_return`, { product_ids }),
  create_complaint: (params) => request("/api/complaints/create", params),
  create_ticket: (params) => request("/api/tickets/create", params),
  update_info: ({ user_id, info }) =>
    request(`/api/users/${user_id}/update_info`, { info }),
};
