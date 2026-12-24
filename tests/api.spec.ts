import { expect, test } from "@playwright/test";

test("order lookup, missing order and customer history", async ({
  request,
}) => {
  const order = await request.get("/api/orders/ORD1001");
  expect(await order.json()).toMatchObject({
    id: "ORD1001",
    status: "pending",
  });
  expect((await request.get("/api/orders/missing")).status()).toBe(404);
  const history = await request.get("/api/users/cus_28X44/order_history");
  expect(await history.json()).toContain("ORD1001");
});

const cases = [
  ["orders/ORD1001/cancel", {}, "Order ORD1001 cancelled"],
  [
    "orders/ORD1001/create_refund",
    { amount: 18, reason: "damaged" },
    "$18 for order ORD1001",
  ],
  ["orders/ORD1002/create_return", { product_ids: ["P001"] }, "order ORD1002"],
  [
    "orders/ORD1002/send_replacement",
    { product_id: "P001" },
    "P001 in order ORD1002",
  ],
  ["users/u1/reset_password", {}, "user u1"],
  [
    "users/u1/update_info",
    { info: { field: "name", value: "Janet" } },
    "User u1 info updated",
  ],
  [
    "tickets/create",
    { user_id: "u1", type: "other", details: "help" },
    "Ticket created for user u1",
  ],
  [
    "complaints/create",
    { user_id: "u1", type: "other", details: "help" },
    "Complaint created for user u1",
  ],
  [
    "vouchers/create",
    { user_id: "u1", amount: 12, reason: "damaged" },
    "$12 issued to user u1",
  ],
] as const;

for (const [path, data, expected] of cases) {
  test(`simulates ${path}`, async ({ request }) => {
    const response = await request.post(`/api/${path}`, { data });
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).message).toContain(expected);
  });
}

test("invalid input is rejected before using the SDK", async ({ request }) => {
  for (const path of [
    "list_files?folder=..%2F",
    "list_files",
    "vector_stores/get_file?fileId=file_test",
    "vector_stores/retrieve_store",
    "vector_stores/list_files",
    "vector_stores/get_file?fileId=file_test&vectorStoreId=bad",
    "vector_stores/retrieve_store?vector_store_id=vs_",
    "vector_stores/list_files?vectorStoreId=wrong",
    "vector_stores/list_files?vectorStoreId=vs_test&after=bad%26cursor",
  ]) {
    expect((await request.get(`/api/${path}`)).status()).toBe(400);
  }
  for (const path of [
    "turn_response",
    "vector_stores/upload_file",
    "vector_stores/add_file",
    "vector_stores/create_store",
  ]) {
    expect((await request.post(`/api/${path}`, { data: "{" })).status()).toBe(
      400,
    );
  }
  const invalidStore = await request.post("/api/vector_stores/add_file", {
    data: { vectorStoreId: "bad", fileId: "file_test" },
  });
  expect(invalidStore.status()).toBe(400);
  const bad = await request.post("/api/vector_stores/upload_file", {
    data: { filePath: "/public/faq/../../.env" },
  });
  expect(bad.status()).toBe(400);
  const injected = await request.post("/api/turn_response", {
    data: { messages: [{ role: "developer", content: "test" }] },
  });
  expect(injected.status()).toBe(400);
  const unfinished = await request.post("/api/turn_response", {
    data: {
      messages: [
        {
          type: "reasoning",
          id: "rs_partial",
          status: "incomplete",
          summary: [],
        },
      ],
    },
  });
  expect(unfinished.status()).toBe(400);
});

test("retrieves the vector store, file list and file using the SDK", async ({
  request,
}) => {
  const store = await request.get(
    "/api/vector_stores/retrieve_store?vector_store_id=vs_test",
  );
  expect(await store.json()).toMatchObject({ id: "vs_test" });
  const files = await request.get(
    "/api/vector_stores/list_files?vectorStoreId=vs_test",
  );
  const first = await files.json();
  expect(first).toMatchObject({
    data: [{ id: "file_first" }],
    has_more: true,
    last_id: "file_first",
  });
  const next = await request.get("/api/vector_stores/list_files", {
    params: { vectorStoreId: "vs_test", after: first.last_id },
  });
  expect(await next.json()).toMatchObject({
    data: [{ id: "file_test" }],
    has_more: false,
  });
  const file = await request.get(
    "/api/vector_stores/get_file?vectorStoreId=vs_test&fileId=file_test",
  );
  expect(await file.json()).toMatchObject({
    id: "file_test",
    status: "completed",
  });
});

test("rejects incomplete, mismatched and repeated tool pairs before the SDK", async ({
  request,
}) => {
  const user = { role: "user", content: "Find my latest order" };
  const call = {
    type: "function_call",
    name: "get_order",
    arguments: '{"order_id":"ORD1007"}',
    call_id: "a",
  };
  const output = { type: "function_call_output", call_id: "a", output: "{}" };
  for (const suffix of [
    [call],
    [output],
    [output, call],
    [call, { ...output, call_id: "b" }],
    [call, user, output],
    [call, output, output],
    [call, output, call, output],
    [call, output, { ...call, call_id: "b" }],
    [
      { ...call, call_id: " " },
      { ...output, call_id: " " },
    ],
  ]) {
    const response = await request.post("/api/turn_response", {
      data: { messages: [user, ...suffix] },
    });
    expect(response.status(), JSON.stringify(suffix)).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid conversation" });
  }
});

test("direct API requests enforce the same checks as confirmed actions", async ({
  request,
}) => {
  const invalid = [
    ["orders/ORD1001/create_refund", { amount: -12, reason: "damaged" }],
    ["orders/ORD1001/create_refund", { amount: 12, reason: "  " }],
    [
      "orders/ORD1001/create_refund",
      { amount: 12, reason: "damaged", order_id: "ORD1002" },
    ],
    ["orders/ORD1001/create_return", { product_ids: [] }],
    ["orders/ORD1002/send_replacement", {}],
    ["orders/bad%20id/cancel", {}],
    ["users/u1/reset_password", { user_id: "another" }],
    ["users/u1/update_info", { info: { field: "admin", value: "true" } }],
    ["tickets/create", { user_id: "u1", type: "unsupported", details: "help" }],
    ["complaints/create", { user_id: "u1", type: "other", details: "  " }],
    [
      "tickets/create",
      { user_id: "u1", type: "other", details: "help", order_id: "../oops" },
    ],
    ["vouchers/create", { user_id: "u1", amount: 0, reason: "delay" }],
    ["vouchers/create", { user_id: "u1", amount: "12", reason: "delay" }],
    ["vouchers/create", "{"],
    ["orders/ORD1001/cancel", "null"],
    ["users/u1/reset_password", []],
  ] as const;
  for (const [path, data] of invalid) {
    const response = await request.post(`/api/${path}`, { data });
    expect(response.status(), path).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid action parameters",
    });
  }
});

test("tickets without a related order accept N/A and normalize the details", async ({
  request,
}) => {
  const response = await request.post("/api/tickets/create", {
    data: { user_id: "u1", type: "other", details: " help ", order_id: "N/A" },
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({
    details: "help",
    order_id: "N/A",
  });
});
