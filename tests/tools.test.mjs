import assert from "node:assert/strict";
import test from "node:test";
import {
  automaticTools,
  isToolName,
  toolSchemas,
} from "../config/tools-list.ts";

test("only explicitly trusted functions run automatically", () => {
  assert.deepEqual([...automaticTools].sort(), [
    "create_ticket",
    "get_order",
    "get_order_history",
  ]);
  for (const key of ["constructor", "__proto__", "toString", "unknown"])
    assert.equal(isToolName(key), false);
  for (const key of Object.keys(toolSchemas)) assert.ok(isToolName(key));
});

test("tool validation rejects unsafe URL segments, extra keys and invalid amounts", () => {
  for (const order_id of [
    "",
    "..",
    "./cancel",
    "../admin",
    "x?other",
    "%2f",
    "foo#bar",
  ]) {
    assert.equal(
      toolSchemas.cancel_order.safeParse({ order_id }).success,
      false,
    );
  }
  const refund = { order_id: "ORD1001", amount: 42.5, reason: "damaged" };
  assert.deepEqual(toolSchemas.create_refund.parse(refund), refund);
  for (const amount of [-1, 0, "10", null, Infinity]) {
    assert.equal(
      toolSchemas.create_refund.safeParse({ ...refund, amount }).success,
      false,
    );
  }
  assert.equal(
    toolSchemas.create_refund.safeParse({ ...refund, admin: true }).success,
    false,
  );
});

test("returns and updates require structured arguments", () => {
  assert.equal(
    toolSchemas.create_return.safeParse({ order_id: "O", product_ids: [] })
      .success,
    false,
  );
  assert.equal(
    toolSchemas.update_info.safeParse({
      user_id: "U",
      info: { field: "role", value: "admin" },
    }).success,
    false,
  );
  assert.ok(
    toolSchemas.update_info.safeParse({
      user_id: "U",
      info: { field: "name", value: "Janet" },
    }).success,
  );
});
