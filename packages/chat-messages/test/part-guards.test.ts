import assert from "node:assert/strict";
import {
  isMessagePart,
  isTodoItem,
  isTodoItemStatus,
  isTodoPart,
  isToolCallPart,
  isToolCallState,
} from "../src/part-guards.js";

function test(name: string, run: () => void): void {
  try {
    run();
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

const todoItem = { id: "task-1", title: "Ship", status: "pending" };
const todoPart = {
  id: "todo-1",
  type: "todo",
  items: [todoItem],
  revision: 1,
};
const toolCallPart = {
  id: "tool-1",
  type: "tool-call",
  toolCallId: "call-1",
  toolName: "search",
  state: "executing",
};

test("todo and tool-call enums reject non-strings and unknown strings", () => {
  assert.equal(isTodoItemStatus("done"), true);
  assert.equal(isTodoItemStatus("waiting"), false);
  assert.equal(isTodoItemStatus(1), false);
  assert.equal(isToolCallState("executing"), true);
  assert.equal(isToolCallState("waiting"), false);
  assert.equal(isToolCallState(null), false);
});

test("todo item guard checks required and optional fields", () => {
  assert.equal(isTodoItem(todoItem), true);
  assert.equal(isTodoItem({ ...todoItem, description: "Details" }), true);
  assert.equal(isTodoItem(null), false);
  assert.equal(isTodoItem({ ...todoItem, id: "  " }), false);
  assert.equal(isTodoItem({ ...todoItem, title: 1 }), false);
  assert.equal(isTodoItem({ ...todoItem, status: "waiting" }), false);
  assert.equal(isTodoItem({ ...todoItem, description: 1 }), false);
});

test("todo part guard checks type, id, items, and finite revision", () => {
  assert.equal(isTodoPart(todoPart), true);
  assert.equal(isTodoPart(null), false);
  assert.equal(isTodoPart({ ...todoPart, type: "text" }), false);
  assert.equal(isTodoPart({ ...todoPart, id: "" }), false);
  assert.equal(isTodoPart({ ...todoPart, items: {} }), false);
  assert.equal(
    isTodoPart({ ...todoPart, items: [{ ...todoItem, title: 1 }] }),
    false,
  );
  assert.equal(isTodoPart({ ...todoPart, revision: Number.NaN }), false);
});

test("tool-call part guard checks every required field", () => {
  assert.equal(isToolCallPart(toolCallPart), true);
  assert.equal(isToolCallPart(null), false);
  assert.equal(isToolCallPart({ ...toolCallPart, type: "text" }), false);
  assert.equal(isToolCallPart({ ...toolCallPart, id: "" }), false);
  assert.equal(isToolCallPart({ ...toolCallPart, toolCallId: "" }), false);
  assert.equal(isToolCallPart({ ...toolCallPart, toolName: "" }), false);
  assert.equal(isToolCallPart({ ...toolCallPart, state: "waiting" }), false);
});

test("message part guard validates built-in and custom part shapes", () => {
  assert.equal(isMessagePart(null), false);
  assert.equal(isMessagePart({ id: "", type: "text", text: "hello" }), false);
  assert.equal(isMessagePart({ id: "p", type: 1 }), false);

  assert.equal(isMessagePart({ id: "p", type: "text", text: "hello" }), true);
  assert.equal(isMessagePart({ id: "p", type: "text" }), false);
  assert.equal(
    isMessagePart({ id: "p", type: "reasoning", text: "why" }),
    true,
  );
  assert.equal(isMessagePart({ id: "p", type: "reasoning" }), false);
  assert.equal(isMessagePart(toolCallPart), true);

  assert.equal(
    isMessagePart({ id: "p", type: "file", mediaType: "image/png" }),
    true,
  );
  assert.equal(
    isMessagePart({ id: "p", type: "file", mediaType: "image/png", url: 1 }),
    false,
  );
  assert.equal(
    isMessagePart({ id: "p", type: "file", mediaType: "image/png", data: 1 }),
    false,
  );
  assert.equal(
    isMessagePart({ id: "p", type: "source", url: "https://example.test" }),
    true,
  );
  assert.equal(isMessagePart({ id: "p", type: "source", url: 1 }), false);
  assert.equal(
    isMessagePart({
      id: "p",
      type: "source",
      url: "https://example.test",
      title: 1,
    }),
    false,
  );
  assert.equal(
    isMessagePart({
      id: "p",
      type: "source",
      url: "https://example.test",
      snippet: 1,
    }),
    false,
  );
  assert.equal(isMessagePart(todoPart), true);
  assert.equal(isMessagePart({ ...todoPart, items: [{}] }), false);

  assert.equal(isMessagePart({ id: "p", type: "x-weather", data: {} }), true);
  assert.equal(isMessagePart({ id: "p", type: "x-weather" }), false);
  assert.equal(isMessagePart({ id: "p", type: "unknown" }), false);
});
