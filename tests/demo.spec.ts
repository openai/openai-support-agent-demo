import { expect, type Page, test } from "@playwright/test";

async function send(page: Page, message: string) {
  const input = page.getByLabel("Customer message", { exact: true });
  await input.fill(message);
  await input.press("Enter");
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
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(
    page.getByText("Order ORD1002 cancelled successfully"),
  ).toBeVisible();
  expect(calls).toEqual([
    "/api/orders/ORD1002/cancel",
    "/api/orders/ORD1002/cancel",
  ]);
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
