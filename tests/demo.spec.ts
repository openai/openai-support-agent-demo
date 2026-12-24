import { expect, type Page, test } from "@playwright/test";

async function send(page: Page, message: string) {
  const input = page.getByLabel("Customer message", { exact: true });
  await input.fill(message);
  await input.press("Enter");
}

for (const sender of ["Agent", "Customer"]) {
  test(`${sender} typing dots align with the incoming message`, async ({
    page,
  }) => {
    await page.goto("/");
    const input = page.getByLabel(`${sender} message`, { exact: true });
    const message = `Hello from the ${sender}`;
    await input.fill(message);

    const indicator = page.getByRole("status");
    await expect(indicator).toHaveText(`${sender} is typing`);
    const typingX = await indicator.evaluate(
      (el) => el.getBoundingClientRect().x,
    );
    await input.press("Enter");
    await expect(indicator).toHaveCount(0);

    // The customer pane comes first, followed by the representative's pane.
    const copies = page.getByText(message, { exact: true });
    await expect(copies).toHaveCount(2);
    const incoming = sender === "Agent" ? copies.first() : copies.last();
    const messageX = await incoming.evaluate(
      (text) => text.getBoundingClientRect().x,
    );
    expect(typingX).toBeCloseTo(messageX, 0);
  });
}

test("customer sees only what the representative actually sends", async ({
  page,
}) => {
  await page.goto("/");
  await send(page, "hi");
  await expect(page.getByText("Hello 📦")).toHaveCount(1);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByLabel("Agent message", { exact: true });
  await expect(editor).toHaveValue("Hello 📦");
  await editor.fill("Edited response");
  await editor.press("Enter");
  await expect(page.getByText("Edited response")).toHaveCount(2);
  await send(page, "follow up");
  await expect(page.getByText(/assistant.*Edited response/)).toBeVisible();
  await expect(page.getByText(/Hello 📦/)).toHaveCount(0);
});

test("sensitive action waits for confirmation, uses edits and recovers from errors", async ({
  page,
}) => {
  const calls: string[] = [];
  await page.route("**/cancel", async (route) => {
    calls.push(new URL(route.request().url()).pathname);
    if (calls.length === 1) await route.fulfill({ status: 500 });
    else await route.continue();
  });
  await page.goto("/");
  await send(page, "cancel");
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByText("Waiting for confirmation.")).toHaveCount(2);
  await page.getByRole("button", { name: "Cancel order", exact: true }).click();
  expect(calls).toEqual([]);
  const order = page.getByLabel("order_id");
  await expect(order).toHaveValue("ORD1001");
  await order.fill("ORD1002");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText(/Action failed/)).toBeVisible();
  await expect(order).toHaveValue("ORD1002");
  const continuation = page.waitForRequest("**/api/turn_response");
  await page.getByRole("button", { name: "Confirm" }).click();
  const { messages } = (await continuation).postDataJSON();
  const [, proposal, pending, sent, execution, outcome] = messages;
  expect(messages).toHaveLength(6);
  expect(JSON.parse(proposal.arguments)).toEqual({ order_id: "ORD1001" });
  expect(JSON.parse(pending.output)).toEqual({ status: "pending_approval" });
  expect(sent).toEqual({
    role: "assistant",
    content: "Waiting for confirmation.",
  });
  expect(execution).toMatchObject({
    type: "function_call",
    name: "cancel_order",
  });
  expect(execution.call_id).not.toBe(proposal.call_id);
  expect(JSON.parse(execution.arguments)).toEqual({ order_id: "ORD1002" });
  expect(outcome).toMatchObject({
    type: "function_call_output",
    call_id: execution.call_id,
  });
  expect(JSON.parse(outcome.output)).toEqual({
    status: "approved",
    result: { message: "Order ORD1002 cancelled successfully" },
  });
  await expect(
    page.getByText("Order ORD1002 cancelled successfully"),
  ).toBeVisible();
  expect(calls).toEqual([
    "/api/orders/ORD1002/cancel",
    "/api/orders/ORD1002/cancel",
  ]);
});

test("the agent can verify an approved action even if drafting fails", async ({
  page,
}) => {
  await page.goto("/");
  await send(page, "cancel");
  await expect(page.getByRole("button", { name: "Send now" })).toBeVisible();
  await page.route("**/api/turn_response", (route) =>
    route.fulfill({ status: 502 }),
  );
  const action = page.getByRole("button", {
    name: "Cancel order",
    exact: true,
  });
  await action.click();
  await page.getByLabel("order_id").fill("ORD1002");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText(/Could not generate a suggestion/)).toBeVisible();
  await expect(action).toHaveCount(0);
  await page.getByRole("button", { name: "Approved cancel order" }).click();
  const blocks = page.locator("pre code");
  await expect(blocks).toHaveCount(2);
  expect(JSON.parse(await blocks.first().innerText())).toEqual({
    order_id: "ORD1002",
  });
  expect(JSON.parse(await blocks.last().innerText()).result.message).toBe(
    "Order ORD1002 cancelled successfully",
  );
});

test("a manual ticket reports the submitted values without a pending proposal", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create ticket" }).click();
  await page.getByLabel("details").fill("  Checkout freezes  ");
  const continuation = page.waitForRequest("**/api/turn_response");
  await page.getByRole("button", { name: "Confirm" }).click();
  const { messages } = (await continuation).postDataJSON();
  expect(messages).toHaveLength(2);
  expect(messages[0].name).toBe("create_ticket");
  expect(JSON.parse(messages[0].arguments).details).toBe("Checkout freezes");
  expect(JSON.parse(messages[1].output).result.details).toBe(
    "Checkout freezes",
  );
  await expect(
    page.getByText("Ticket created for user cus_28X44"),
  ).toBeVisible();
});

test("a missing order produces a follow-up suggestion", async ({ page }) => {
  await page.goto("/");
  await send(page, "missing");
  await expect(page.getByText("Can you check the order ID?")).toBeVisible();
  await expect(page.getByText("Send now")).toBeVisible();
});

test("order history runs automatically and stays in the agent view", async ({
  page,
}) => {
  await page.goto("/");
  await send(page, "history");
  await expect(page.getByText("Your order history is ready.")).toBeVisible();
  await page.getByRole("button", { name: "Called get order history" }).click();
  await expect(page.getByText(/ORD1001/)).toHaveCount(1);
  const history = JSON.parse(await page.locator("pre code").last().innerText());
  await expect(page.getByText("# Orders").locator("..")).toHaveText(
    `# Orders${history.length}`,
  );
});

test("highlighted tool results render untrusted data as text", async ({
  page,
}) => {
  const payload = '</code><img src=x onerror="window.injected=true"> & 📦';
  await page.route("**/order_history", (route) =>
    route.fulfill({ json: [payload] }),
  );
  await page.goto("/");
  await send(page, "history");
  await page.getByRole("button", { name: "Called get order history" }).click();
  const blocks = page.locator("pre code");
  await expect(blocks).toHaveCount(2);
  await expect(blocks.first().locator(".property")).toHaveText('"user_id"');
  await expect(blocks.last().locator(".string")).toHaveText(
    JSON.stringify(payload),
  );
  await expect(page.locator("img[src=x]")).toHaveCount(0);
  expect(JSON.parse(await blocks.last().innerText())).toEqual([payload]);
});

test("dismissing a confirmation with Escape restores focus without executing", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/cancel", (route) => {
    requests++;
    return route.abort();
  });
  await page.goto("/");
  await send(page, "cancel");
  const trigger = page.getByRole("button", {
    name: "Cancel order",
    exact: true,
  });
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("order_id")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(requests).toBe(0);
});

test("search results link to the right article and display citations", async ({
  page,
}) => {
  await page.goto("/");
  await send(page, "articles");
  await expect(page.getByText("returns.md")).toBeVisible();
  await expect(page.getByText("Return policy", { exact: true })).toBeVisible();
  await expect(page.getByText("Low relevance")).toHaveCount(0);
  await expect(page.locator('a[href="/faq?section=returns"]')).toBeVisible();
});

for (const prompt of ["interrupt", "repeat"]) {
  test(`${prompt} ends safely and the next turn still works`, async ({
    page,
  }) => {
    await page.goto("/");
    await send(page, prompt);
    await expect(page.getByText(/Could not generate/)).toBeVisible();
    await expect(page.getByText("Send now")).toHaveCount(0);
    await send(page, "hi");
    await expect(page.getByText("Send now")).toBeVisible();
  });
}

test("mobile customer and agent views and case context", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByLabel("Customer message", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Agent message", { exact: true })).toBeHidden();
  await page.getByRole("switch").click();
  await expect(page.getByLabel("Agent message", { exact: true })).toBeVisible();
  await page.getByLabel("Open Context Panel").click();
  await expect(page.getByRole("dialog").getByText("Janet Deer")).toBeVisible();
});

for (const [path, title] of [
  ["faq", "Public FAQ"],
  ["kb", "Internal Knowledge Base"],
]) {
  test(`loads and highlights ${path} deep links`, async ({ page }) => {
    await page.goto(`/${path}?section=returns`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator("#returns")).toHaveClass(/bg-orange-50/);
  });
}

test("initialization stops on upload errors and can be retried", async ({
  page,
}) => {
  await page.goto("/init_vs");
  await page.route(
    "**/upload_file",
    (route) => route.fulfill({ status: 500 }),
    { times: 1 },
  );
  const init = page.getByRole("button", { name: "Initialize vector store" });
  await init.click();
  await expect(page.getByText(/Failed to upload/)).toBeVisible();
  await expect(page.getByText("vs_test")).toHaveCount(0);
  await init.click();
  await expect(page.getByText("vs_test")).toBeVisible({ timeout: 20000 });
});

test("the SDK receives completed reasoning alongside tool calls, separate from chat", async ({
  page,
}) => {
  await page.goto("/");
  await send(page, "reasoning lookup");
  await expect(page.getByText("Lookup continued.")).toBeVisible();
  await expect(page.getByText("opaque-test-data")).toHaveCount(0);
});

for (const [name, ending] of [
  ["get_order_history", "response.failed"],
  ["get_order_history", "response.incomplete"],
  ["get_order_history", "disconnect"],
  ["cancel_order", "response.failed"],
  ["create_ticket", "response.incomplete"],
  ["create_ticket", "duplicate"],
  ["create_ticket", "incomplete item"],
  ["constructor", "response.completed"],
] as const) {
  test(`${name} with ${ending} cannot execute or leave a pending action`, async ({
    page,
  }) => {
    const actions: string[] = [];
    await page.route("**/api/{users,orders,tickets}/**", (route) => {
      actions.push(route.request().url());
      return route.abort();
    });
    const item = {
      type: "function_call",
      name,
      id: "fc_bad",
      call_id: "call_bad",
      arguments: JSON.stringify(
        name === "create_ticket"
          ? {
              user_id: "cus_28X44",
              order_id: "ORD1001",
              details: "test",
              type: "other",
            }
          : name === "cancel_order"
            ? { order_id: "ORD1001" }
            : { user_id: "cus_28X44" },
      ),
    };
    const done = {
      type: "response.output_item.done",
      item: {
        ...item,
        status: ending === "incomplete item" ? "incomplete" : "completed",
      },
    };
    const events: unknown[] = [
      {
        type: "response.output_item.added",
        item: { ...item, status: "in_progress" },
      },
      done,
    ];
    if (ending === "duplicate") events.push(done);
    if (ending !== "disconnect")
      events.push({
        type: ending.startsWith("response.") ? ending : "response.completed",
      });
    await page.route(
      "**/api/turn_response",
      (route) =>
        route.fulfill({
          contentType: "application/x-ndjson",
          body: events.map((event) => JSON.stringify(event)).join("\n"),
        }),
      { times: 1 },
    );
    await page.goto("/");
    await send(page, "broken turn");
    await page.getByRole("button", { name: "Tool failed" }).click();
    await expect(page.getByText("No result available.")).toBeVisible();
    expect(actions).toEqual([]);
    await expect(
      page.getByRole("button", { name: "Cancel order", exact: true }),
    ).toHaveCount(0);
    const recovery = page.waitForRequest("**/api/turn_response");
    await send(page, "hi");
    expect((await recovery).postDataJSON().messages).toEqual([
      { role: "user", content: "broken turn" },
      { role: "user", content: "hi" },
    ]);
    await expect(page.getByText("Send now")).toBeVisible();
  });
}

test("a delayed second lookup keeps both tool results in the next turn", async ({
  page,
}) => {
  const turns: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/turn_response")) turns.push(request.url());
  });
  const gate = Promise.withResolvers<void>();
  await page.route("**/api/orders/ORD1007", async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto("/");
  const lookup = page.waitForRequest("**/api/orders/ORD1007");
  await send(page, "latest order");
  await lookup;
  try {
    await expect(page.getByText("Calling get order...")).toBeVisible();
    expect(turns).toHaveLength(2);
    await expect(page.getByRole("button", { name: "Send now" })).toHaveCount(0);
  } finally {
    gate.resolve();
  }
  await expect(page.getByText("Found ORD1007.")).toBeVisible();
  expect(turns).toHaveLength(3);
});

test("a configuration error gives the agent setup guidance without echoing server data", async ({
  page,
}) => {
  await page.route(
    "**/api/turn_response",
    (route) =>
      route.fulfill({
        status: 500,
        json: { code: "invalid_vector_store_id", error: "private details" },
      }),
    { times: 1 },
  );
  await page.goto("/");
  await send(page, "hi");
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Invalid VECTOR_STORE_ID" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("/init_vs");
  await expect(page.getByText("private details")).toHaveCount(0);
  await send(page, "hi");
  await expect(page.getByText("Send now")).toBeVisible();
  await expect(alert).toHaveCount(0);
});

test("a replayed call ID cannot create a second ticket or break the next turn", async ({
  page,
}) => {
  let tickets = 0;
  await page.route("**/api/tickets/create", (route) => {
    tickets++;
    return route.continue();
  });
  await page.goto("/");
  await send(page, "repeat ticket");
  await expect(page.getByText("Tool failed")).toBeVisible();
  expect(tickets).toBe(1);
  const recovery = page.waitForRequest("**/api/turn_response");
  await send(page, "hi");
  expect((await recovery).postDataJSON().messages).toEqual([
    { role: "user", content: "repeat ticket" },
    expect.objectContaining({
      type: "function_call",
      call_id: "call_replayed",
    }),
    expect.objectContaining({
      type: "function_call_output",
      call_id: "call_replayed",
    }),
    { role: "user", content: "hi" },
  ]);
  await expect(page.getByText("Send now")).toBeVisible();
});

test("editing a suggestion can append to an existing agent draft without sending it", async ({
  page,
}) => {
  await page.goto("/");
  const editor = page.getByLabel("Agent message", { exact: true });
  await editor.fill("I checked your order.");
  await send(page, "hi");
  await page.getByRole("button", { name: "Append to draft" }).click();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("I checked your order.\n\nHello 📦");
  await expect(
    page.getByText("I checked your order.", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Hello 📦", { exact: true })).toHaveCount(0);
  await editor.press("Enter");
  await expect(
    page.getByText("I checked your order.", { exact: true }),
  ).toHaveCount(2);
  await expect(page.getByText("Hello 📦", { exact: true })).toHaveCount(2);
});

test("customer and suggested Markdown render image labels without loading pixels", async ({
  page,
}) => {
  const loads: string[] = [];
  await page.route("https://tracking.invalid/**", (route) => {
    loads.push(route.request().url());
    return route.abort();
  });
  const delta = "![agent preview](https://tracking.invalid/agent.gif)";
  await page.route("**/api/turn_response", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body: [
        { type: "response.output_text.delta", item_id: "draft", delta },
        { type: "response.completed" },
      ]
        .map((e) => JSON.stringify(e))
        .join("\n"),
    }),
  );
  await page.goto("/");
  await send(page, "![order details](https://tracking.invalid/customer.gif)");
  await expect(page.getByText("order details", { exact: true })).toHaveCount(2);
  await expect(page.getByText("agent preview", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Send now" }).click();
  await expect(page.getByText("agent preview", { exact: true })).toHaveCount(2);
  await expect(page.locator('img[src*="tracking.invalid"]')).toHaveCount(0);
  expect(loads).toEqual([]);
});
