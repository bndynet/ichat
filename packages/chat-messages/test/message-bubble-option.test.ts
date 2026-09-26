import assert from "node:assert/strict";
import { ChatMessageElement } from "../src/components/chat-message.js";
import { textPart, type ChatMessage } from "../src/types.js";

function test(name: string, run: () => void): void {
  try {
    run();
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

interface RenderedParts {
  /** Static markup of the template. */
  markup: string;
  /** String-valued dynamic bindings (role and modifier classes). */
  values: string;
}

function renderParts(message: ChatMessage): RenderedParts {
  // `ChatMessageElement` creates a `StreamingController`, which reads
  // `window.matchMedia`; Node has no DOM, so provide the one API it needs.
  const globalWithWindow = globalThis as unknown as {
    window?: { matchMedia(query: string): { matches: boolean } };
  };
  globalWithWindow.window ??= {
    matchMedia: () => ({ matches: true }),
  };

  const el = new ChatMessageElement();
  el.message = message;
  const template = el.render() as unknown as {
    strings: readonly string[];
    values: readonly unknown[];
  };
  return {
    markup: template.strings.join(""),
    values: template.values
      .filter((value): value is string => typeof value === "string")
      .join("\n"),
  };
}

function makeMessage(bubble?: boolean): ChatMessage {
  return {
    id: "m1",
    role: "assistant",
    parts: [textPart("hello")],
    ...(bubble === undefined ? {} : { bubble }),
  };
}

test("messages render with a bubble by default", () => {
  const { values } = renderParts(makeMessage());
  assert.match(values, /assistant/);
  assert.doesNotMatch(values, /message--no-bubble/);
});

test("bubble: true keeps the bubble", () => {
  const { values } = renderParts(makeMessage(true));
  assert.doesNotMatch(values, /message--no-bubble/);
});

test("bubble: false adds the borderless message class", () => {
  const { values } = renderParts(makeMessage(false));
  assert.match(values, /message--no-bubble/);
});
