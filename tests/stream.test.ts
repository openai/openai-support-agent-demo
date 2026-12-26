import assert from "node:assert/strict";
import test from "node:test";
import { readEvents } from "../lib/stream.ts";

function bytes(...chunks: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

test("SDK events survive every UTF-8 split, blank lines and an unterminated last line", async () => {
  const events = [{ delta: "📦 café" }, { type: "response.completed" }];
  const data = new TextEncoder().encode(
    events.map((event) => JSON.stringify(event)).join("\r\n\n"),
  );
  for (let split = 0; split <= data.length; split++) {
    assert.deepEqual(
      await Array.fromAsync(
        readEvents(bytes(data.slice(0, split), data.slice(split))),
      ),
      events,
    );
  }
});

test("invalid JSON fails the turn instead of silently truncating it", async () => {
  await assert.rejects(
    Array.fromAsync(readEvents(bytes(new TextEncoder().encode('{"type":')))),
    SyntaxError,
  );
});

test("leaving a stream early releases the upstream reader", async () => {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("{}\n"));
    },
    cancel() {
      cancelled = true;
    },
  });
  for await (const event of readEvents(body)) {
    assert.deepEqual(event, {});
    break;
  }
  assert.equal(cancelled, true);
  assert.equal(body.locked, false);
});

test("a failed read releases the reader and preserves the error", async () => {
  const error = new Error("read failed");
  const body = new ReadableStream<Uint8Array>({
    pull() {
      throw error;
    },
  });
  await assert.rejects(Array.fromAsync(readEvents(body)), error);
  assert.equal(body.locked, false);
});
