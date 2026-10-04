/**
 * Browser-level Store × ownership lifecycle tests for `<i-chat>`.
 *
 * Runs in a real browser DOM via Vite dev server.  Verifies rendered
 * component behaviour: uncontrolled/controlled mutations, child-component
 * state synchronisation, event contracts, and busy-state reflection.
 *
 * Results are rendered into the page DOM and also exposed as
 * `window.__ICHAT_STORE_TESTS__`.
 */

import "../../src/components/chat.js";
import type {
  Chat,
  ChatConfirmationChangeDetail,
  ChatConfirmationResult,
} from "../../src/components/chat.js";
import type { ChatConfirmation } from "../../src/components/chat-confirmation.js";
import type { ChatBeforeSendContext } from "../../src/middleware/chat-middleware.js";
import type { ComposerInteractionController } from "../../src/controllers/composer-interaction-controller.js";
import type {
  ChatMessage,
  MessagesChangeDetail,
  TextPart,
} from "@bndynet/ichat-messages";
import type { ChatInput, ChatSendDetail } from "@bndynet/ichat-input";

// ── Test harness ──────────────────────────────────────────────────────────

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];
let testChain: Promise<void> = Promise.resolve();

function test(name: string, fn: () => void | Promise<void>): void {
  results.push({ name, passed: false, detail: "pending" });
  const idx = results.length - 1;

  testChain = testChain.then(async () => {
    try {
      await fn();
      results[idx] = { name, passed: true };
    } catch (err) {
      results[idx] = { name, passed: false, detail: String(err) };
    }
    renderResults();
  });
}

function assert(
  condition: unknown,
  msg = "assertion failed",
): asserts condition {
  if (!condition) throw new Error(msg);
}

function assertEqual<T>(actual: T, expected: T, msg?: string): void {
  if (actual !== expected) {
    throw new Error(
      msg ??
        `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function assertDeepEqual<T>(actual: T, expected: T, msg?: string): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(msg ?? `expected ${b}, got ${a}`);
  }
}

function renderResults(): void {
  const statusEl = document.getElementById("status")!;
  const resultsEl = document.getElementById("results")!;
  const allDone = results.every(
    (r) => r.passed !== undefined && r.detail !== "pending",
  );
  const anyFail = results.some((r) => !r.passed && r.detail !== "pending");

  if (!allDone) {
    statusEl.dataset.state = "running";
    statusEl.textContent = `Running… (${results.filter((r) => r.passed || r.detail !== "pending").length}/${results.length})`;
  } else if (anyFail) {
    statusEl.dataset.state = "failed";
    statusEl.textContent = `FAILED — ${results.filter((r) => !r.passed).length}/${results.length} failures`;
  } else {
    statusEl.dataset.state = "passed";
    statusEl.textContent = `PASSED — ${results.length}/${results.length}`;
  }

  resultsEl.innerHTML = results
    .map(
      (r) =>
        `<div class="result ${r.passed ? "pass" : "fail"}">` +
        `<span class="icon">${r.passed ? "✓" : "✗"}</span>` +
        `<span class="name">${r.name}</span>` +
        (r.detail && r.detail !== "pending"
          ? `<span class="detail">${r.detail}</span>`
          : "") +
        `</div>`,
    )
    .join("");

  (window as any).__ICHAT_STORE_TESTS__ = {
    passed: allDone && !anyFail,
    results,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────

function createChat(): Chat {
  const host = document.getElementById("chat-host")!;
  host.innerHTML = "";
  const el = document.createElement("i-chat") as Chat;
  host.appendChild(el);
  return el;
}

function waitForUpdate(el: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    el.updateComplete?.then(resolve) ?? requestAnimationFrame(() => resolve());
  });
}

function textMsg(id: string, text: string): ChatMessage {
  return {
    id,
    role: "assistant",
    parts: [{ type: "text", id: `t-${id}`, text }],
    streaming: false,
  };
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function withIsolatedChat(
  fn: (chat: Chat) => void | Promise<void>,
): Promise<void> {
  const container = document.createElement("div");
  container.style.cssText = [
    "position: fixed",
    "left: -10000px",
    "top: 0",
    "width: 400px",
    "height: 600px",
  ].join(";");
  document.body.appendChild(container);

  const chat = document.createElement("i-chat") as Chat;
  container.appendChild(chat);

  try {
    await waitForUpdate(chat);
    await fn(chat);
  } finally {
    container.remove();
  }
}

async function activeConfirmation(chat: Chat): Promise<ChatConfirmation> {
  await waitForUpdate(chat);
  const confirmation = chat.shadowRoot?.querySelector(
    "i-chat-confirmation",
  ) as ChatConfirmation | null;
  assert(confirmation, "i-chat-confirmation should be rendered");
  await waitForUpdate(confirmation);
  await nextFrame();
  return confirmation;
}

function confirmationButton(
  confirmation: ChatConfirmation,
  action: "confirm" | "cancel",
): HTMLButtonElement {
  const button = confirmation.shadowRoot?.querySelector(
    `.chat-confirmation__btn--${action}`,
  ) as HTMLButtonElement | null;
  assert(button, `${action} button should be rendered`);
  return button;
}

function confirmationTitle(confirmation: ChatConfirmation): string {
  return (
    confirmation.shadowRoot?.querySelector(".chat-confirmation__title")
      ?.textContent ?? ""
  ).trim();
}

function isVisuallyHidden(element: HTMLElement | null): boolean {
  if (!element || !element.isConnected) return true;
  if (element.hidden || element.closest("[hidden]")) return true;
  const style = getComputedStyle(element);
  return (
    style.display === "none" ||
    style.visibility === "hidden" ||
    element.getClientRects().length === 0
  );
}

function invokeSend(chat: Chat, content: string): Promise<void> {
  return (
    chat as unknown as {
      _handleSend(event: CustomEvent<{ content: string }>): Promise<void>;
    }
  )._handleSend(
    new CustomEvent("send", {
      detail: { content },
      bubbles: true,
      composed: true,
    }),
  );
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function defaultComposer(chat: Chat): ChatInput {
  const input = chat.shadowRoot?.querySelector(
    "i-chat-input",
  ) as ChatInput | null;
  assert(input, "default i-chat-input should be rendered");
  return input;
}

function composerRegion(chat: Chat): HTMLElement {
  const composer = chat.shadowRoot?.querySelector(
    ".chat-composer",
  ) as HTMLElement | null;
  assert(composer, "stable chat composer region should be rendered");
  return composer;
}

function composerInteractionController(
  chat: Chat,
): ComposerInteractionController {
  return (
    chat as unknown as {
      _composerInteractionCtrl: ComposerInteractionController;
    }
  )._composerInteractionCtrl;
}

// ── Test suites ───────────────────────────────────────────────────────────

test("pre-ready: showError preserves a queued reply", async () => {
  const host = document.getElementById("chat-host")!;
  host.innerHTML = "";

  const chat = document.createElement("i-chat") as Chat;
  chat.messages = [textMsg("source", "original")];
  chat.replyMessage("source", textMsg("quoted", "quoted text"));
  chat.showError("initialization failed");
  host.appendChild(chat);

  await waitForUpdate(chat);
  const messagesEl = chat.shadowRoot?.querySelector(
    "i-chat-messages",
  ) as HTMLElement | null;
  assert(messagesEl, "i-chat-messages should be rendered");
  await waitForUpdate(messagesEl);

  const messageEl = messagesEl.shadowRoot?.querySelector(
    '[data-message-id="source"]',
  ) as HTMLElement | null;
  assert(messageEl, "source message should be rendered");
  await waitForUpdate(messageEl);

  assert(
    messageEl.shadowRoot?.querySelector(".message-reply"),
    "reply queued before first render should remain visible",
  );
  assertEqual(
    messagesEl.shadowRoot
      ?.querySelector(".error-banner-text")
      ?.textContent?.trim(),
    "initialization failed",
  );
});

// 1. Uncontrolled mode — rendered DOM
test("uncontrolled: addMessage renders in child messages", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  chat.addMessage(textMsg("m1", "hello"));
  await waitForUpdate(chat);

  const messagesEl = chat.shadowRoot?.querySelector("i-chat-messages");
  assert(messagesEl, "i-chat-messages should be in shadow DOM");
  // The child messages component should have received the message
  assertEqual(chat.messages.length, 1);
  assertEqual(chat.messages[0]?.id, "m1");
});

test("uncontrolled: messages array visible after external assignment", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  chat.messages = [textMsg("ext1", "external")];
  await waitForUpdate(chat);

  assertEqual(chat.messages.length, 1);
  assertEqual(chat.messages[0]?.id, "ext1");
});

test("uncontrolled: multiple mutations chain correctly", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  chat.addMessage(textMsg("a", "first"));
  chat.addMessage(textMsg("b", "second"));
  chat.updateMessage("a", { streaming: true });
  await waitForUpdate(chat);

  assertEqual(chat.messages.length, 2);
  assertEqual(chat.messages[0]?.streaming, true);
});

test("uncontrolled: appendPart adds to message parts", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  chat.addMessage({ id: "m", role: "assistant", parts: [] });
  chat.appendPart("m", { type: "text", id: "p1", text: "added" });
  await waitForUpdate(chat);

  assertEqual(chat.messages[0]?.parts.length, 1);
  const part = chat.messages[0]?.parts[0] as TextPart;
  assertEqual(part.type, "text");
  assertEqual(part.text, "added");
});

test("uncontrolled: clear empties messages", async () => {
  const chat = createChat();
  chat.addMessage(textMsg("a", "first"));
  await waitForUpdate(chat);
  assertEqual(chat.messages.length, 1);

  chat.clear();
  await waitForUpdate(chat);
  assertEqual(chat.messages.length, 0);
});

test("uncontrolled: removeMessage deletes by id", async () => {
  const chat = createChat();
  chat.messages = [textMsg("a", "first"), textMsg("b", "second")];
  await waitForUpdate(chat);

  chat.removeMessage("a");
  await waitForUpdate(chat);
  assertEqual(chat.messages.length, 1);
  assertEqual(chat.messages[0]?.id, "b");
});

// 2. Controlled mode — proposal flow
test("controlled: addMessage does not commit until accepted", async () => {
  const chat = createChat();
  chat.messageMode = "controlled";
  await waitForUpdate(chat);

  let eventFired = false;
  chat.addEventListener("messages-change", (e) => {
    eventFired = true;
    assert(
      (e as CustomEvent).cancelable,
      "controlled event should be cancelable",
    );
    // Accept by writing back
    chat.messages = (e as CustomEvent<MessagesChangeDetail>).detail.messages;
  });

  chat.addMessage(textMsg("proposed", "hello"));
  await waitForUpdate(chat);

  assert(eventFired, "messages-change should have fired");
  assertEqual(chat.messages.length, 1);
  assertEqual(chat.messages[0]?.id, "proposed");
});

test("controlled: rejecting a proposal keeps previous state", async () => {
  const chat = createChat();
  chat.messageMode = "controlled";
  chat.messages = [textMsg("original", "keep")];
  await waitForUpdate(chat);

  chat.addEventListener("messages-change", (e) => {
    e.preventDefault(); // reject
  });

  chat.addMessage(textMsg("rejected", "nope"));
  await waitForUpdate(chat);

  assertEqual(chat.messages.length, 1);
  assertEqual(chat.messages[0]?.id, "original");
});

test("controlled: rejecting the run placeholder leaves the run idle", async () => {
  const chat = createChat();
  chat.messageMode = "controlled";
  await waitForUpdate(chat);

  chat.addEventListener("messages-change", (e) => {
    e.preventDefault();
  });

  const run = chat.createRunController();
  const outcome = run.start([{ type: "text", id: "body", text: "" }]);
  await waitForUpdate(chat);

  assertEqual(outcome.accepted, false);
  assertEqual(outcome.started, false);
  assertEqual(outcome.reason, "mutation-rejected");
  assertEqual(run.status, "idle");
  assertEqual(chat.messages.length, 0);
  assertEqual(run.appendText("body", "hi").ok, false);
  assert(!chat.busy, "a rejected placeholder must not leave the host busy");
});

test("controlled: rejecting completion keeps the run streaming", async () => {
  const chat = createChat();
  chat.messageMode = "controlled";
  await waitForUpdate(chat);

  let reject = false;
  chat.addEventListener("messages-change", (e) => {
    if (reject) {
      e.preventDefault();
      return;
    }
    chat.messages = (e as CustomEvent<MessagesChangeDetail>).detail.messages;
  });

  const run = chat.createRunController();
  run.start([{ type: "text", id: "body", text: "hi" }]);
  await waitForUpdate(chat);
  assertEqual(run.status, "streaming");

  reject = true;
  const outcome = run.complete();
  await waitForUpdate(chat);

  assertEqual(outcome.accepted, false);
  assertEqual(run.status, "streaming");
  assertEqual(chat.messages[0]?.streaming, true);
  assert(chat.busy, "host stays busy while the message is still streaming");
  assertEqual(run.signal.aborted, false);

  reject = false;
  assertEqual(run.complete().accepted, true);
  await waitForUpdate(chat);
  assertEqual(run.status, "completed");
  assertEqual(chat.messages[0]?.streaming, false);
});

test("controlled: busy state reflects accepted messages", async () => {
  const chat = createChat();
  chat.messageMode = "controlled";
  await waitForUpdate(chat);

  chat.addEventListener("messages-change", (e) => {
    chat.messages = (e as CustomEvent<MessagesChangeDetail>).detail.messages;
  });

  chat.addMessage({
    id: "stream",
    role: "assistant",
    parts: [],
    streaming: true,
  });
  await waitForUpdate(chat);

  assert(chat.busy, "should be busy when streaming message is accepted");
  assert(chat.hasAttribute("busy"), "should reflect busy attribute");

  chat.updateMessage("stream", { streaming: false });
  await waitForUpdate(chat);

  assert(!chat.busy, "should not be busy after streaming ends");
});

// 3. Child component sync
test("child: i-chat-messages receives messages binding", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  chat.messages = [textMsg("sync", "synced")];
  await waitForUpdate(chat);

  const messagesEl = chat.shadowRoot?.querySelector("i-chat-messages") as any;
  assert(messagesEl, "i-chat-messages should be present");
  // The child's messages property should mirror the parent's
  assertEqual(messagesEl?.messages?.length, 1);
  assertEqual(messagesEl?.messages?.[0]?.id, "sync");
});

test("child: i-chat-input receives streaming state", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  chat.addMessage({ id: "s", role: "assistant", parts: [], streaming: true });
  await waitForUpdate(chat);

  const inputEl = chat.shadowRoot?.querySelector("i-chat-input") as any;
  assert(inputEl, "i-chat-input should be present");
  assertEqual(inputEl?.streaming, true);

  chat.updateMessage("s", { streaming: false });
  await waitForUpdate(chat);

  assertEqual(inputEl?.streaming, false);
});

// 4. Event contracts
test("events: messages-change bubbles from i-chat", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  let bubbled = false;
  chat.addEventListener("messages-change", () => {
    bubbled = true;
  });

  chat.addMessage(textMsg("event", "test"));
  await waitForUpdate(chat);
  assert(bubbled, "messages-change should bubble");
});

test("events: busy-change fires on streaming transitions", async () => {
  const chat = createChat();
  await waitForUpdate(chat);

  const states: boolean[] = [];
  chat.addEventListener("busy-change", (e) => {
    states.push((e as CustomEvent<{ busy: boolean }>).detail.busy);
  });

  chat.addMessage({ id: "bs", role: "assistant", parts: [], streaming: true });
  await waitForUpdate(chat);
  assertDeepEqual(states, [true]);

  chat.updateMessage("bs", { streaming: false });
  await waitForUpdate(chat);
  assertDeepEqual(states, [true, false]);
});

// 5. Disabled state
test("state: disabled reflects on input", async () => {
  const chat = createChat();
  chat.disabled = true;
  await waitForUpdate(chat);

  assert(chat.hasAttribute("disabled"), "should have disabled attribute");
  const inputEl = chat.shadowRoot?.querySelector("i-chat-input") as any;
  assertEqual(inputEl?.disabled, true);
});

// 6. Confirmation lifecycle
test("confirmation: renders panel and hides the default input", async () => {
  await withIsolatedChat(async (chat) => {
    const input = chat.shadowRoot?.querySelector(
      "i-chat-input",
    ) as HTMLElement | null;
    assert(input, "default input should render before confirmation");
    assert(
      !isVisuallyHidden(input),
      "default input should initially be visible",
    );

    const resultPromise = chat.requestConfirmation({
      id: "render-default",
      title: "Render default",
    });
    const confirmation = await activeConfirmation(chat);

    assertEqual(confirmationTitle(confirmation), "Render default");
    const activeInput = chat.shadowRoot?.querySelector(
      "i-chat-input",
    ) as HTMLElement | null;
    assert(
      isVisuallyHidden(activeInput),
      "default input should be hidden while confirmation is active",
    );

    chat.clearConfirmations();
    await resultPromise;
  });
});

test("confirmation: hides a custom input slot", async () => {
  await withIsolatedChat(async (chat) => {
    const customInput = document.createElement("button");
    customInput.slot = "input";
    customInput.textContent = "Custom input";
    chat.appendChild(customInput);
    await nextFrame();
    await waitForUpdate(chat);

    assert(
      !isVisuallyHidden(customInput),
      "custom input should initially be visible",
    );

    const resultPromise = chat.requestConfirmation({
      id: "render-custom",
      title: "Render custom",
    });
    await activeConfirmation(chat);

    assert(
      isVisuallyHidden(customInput),
      "custom input should be hidden while confirmation is active",
    );

    chat.clearConfirmations();
    await resultPromise;
  });
});

test("composer lifecycle: default input identity and draft survive confirmation", async () => {
  await withIsolatedChat(async (chat) => {
    const input = defaultComposer(chat);
    await waitForUpdate(input);
    const textarea = input.shadowRoot?.querySelector(
      ".chat-input-textarea",
    ) as HTMLTextAreaElement | null;
    assert(textarea, "default composer textarea should be rendered");

    input.setValue("preserved draft");
    assertEqual(textarea.value, "preserved draft");

    const resultPromise = chat.requestConfirmation({
      id: "preserve-draft",
      title: "Preserve draft",
    });
    await activeConfirmation(chat);
    await waitForUpdate(input);

    assertEqual(defaultComposer(chat), input);
    assertEqual(textarea.value, "preserved draft");

    chat.clearConfirmations();
    await resultPromise;
    await waitForUpdate(chat);
    await waitForUpdate(input);

    assertEqual(defaultComposer(chat), input);
    assertEqual(textarea.value, "preserved draft");
    assert(
      !isVisuallyHidden(input),
      "default input should be restored after confirmation",
    );
  });
});

test("composer lifecycle: custom input stays connected during confirmation", async () => {
  interface LifecycleProbe extends HTMLElement {
    connectedCount: number;
    disconnectedCount: number;
  }

  const tag = "i-chat-composer-lifecycle-probe";
  if (!customElements.get(tag)) {
    customElements.define(
      tag,
      class extends HTMLElement {
        connectedCount = 0;
        disconnectedCount = 0;

        connectedCallback(): void {
          this.connectedCount += 1;
        }

        disconnectedCallback(): void {
          this.disconnectedCount += 1;
        }
      },
    );
  }

  await withIsolatedChat(async (chat) => {
    const customInput = document.createElement(tag) as LifecycleProbe;
    customInput.slot = "input";
    chat.appendChild(customInput);
    await nextFrame();
    await waitForUpdate(chat);

    assertEqual(customInput.connectedCount, 1);
    assertEqual(customInput.disconnectedCount, 0);

    const resultPromise = chat.requestConfirmation({
      id: "custom-input-lifecycle",
      title: "Keep custom input mounted",
    });
    await activeConfirmation(chat);

    assertEqual(customInput.connectedCount, 1);
    assertEqual(customInput.disconnectedCount, 0);
    assert(customInput.isConnected, "custom input should remain connected");

    chat.clearConfirmations();
    await resultPromise;
    await waitForUpdate(chat);

    assertEqual(customInput.connectedCount, 1);
    assertEqual(customInput.disconnectedCount, 0);
    assert(customInput.isConnected, "custom input should still be connected");
  });
});

test("composer lifecycle: active interaction locks the default composer", async () => {
  await withIsolatedChat(async (chat) => {
    const composer = composerRegion(chat);
    const input = defaultComposer(chat);
    await waitForUpdate(input);
    const textarea = input.shadowRoot?.querySelector(
      ".chat-input-textarea",
    ) as HTMLTextAreaElement | null;
    assert(textarea, "default composer textarea should be rendered");

    const resultPromise = chat.requestConfirmation({
      id: "composer-lock",
      title: "Lock composer",
    });
    await activeConfirmation(chat);
    await waitForUpdate(input);

    assertEqual(composer.hidden, true);
    assertEqual(composer.inert, true);
    assertEqual(composer.getAttribute("aria-hidden"), "true");
    assertEqual(input.disabled, true);
    assertEqual(textarea.disabled, true);

    textarea.focus();
    assert(
      input.shadowRoot?.activeElement !== textarea,
      "disabled textarea should not receive focus",
    );

    chat.clearConfirmations();
    await resultPromise;
    await waitForUpdate(chat);
    await waitForUpdate(input);

    assertEqual(composer.hidden, false);
    assertEqual(composer.inert, false);
    assertEqual(composer.getAttribute("aria-hidden"), "false");
    assertEqual(input.disabled, false);
    assertEqual(textarea.disabled, false);
  });
});

test("composer lifecycle: active interaction stops voice recognition", async () => {
  let startCount = 0;
  let abortCount = 0;
  const previousDescriptor = Object.getOwnPropertyDescriptor(
    window,
    "SpeechRecognition",
  );

  class MockSpeechRecognition {
    continuous = false;
    interimResults = false;
    lang = "";
    onstart: ((event: Event) => void) | null = null;
    onresult: ((event: Event) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    onend: ((event: Event) => void) | null = null;

    start(): void {
      startCount += 1;
    }

    stop(): void {
      /* no-op */
    }

    abort(): void {
      abortCount += 1;
    }
  }

  Object.defineProperty(window, "SpeechRecognition", {
    configurable: true,
    writable: true,
    value: MockSpeechRecognition,
  });

  try {
    await withIsolatedChat(async (chat) => {
      const input = defaultComposer(chat);
      await waitForUpdate(input);
      const voiceButton = input.shadowRoot?.querySelector(
        ".chat-input-voice",
      ) as HTMLButtonElement | null;
      assert(voiceButton, "voice button should render with the mock API");

      voiceButton.click();
      await waitForUpdate(input);
      assertEqual(startCount, 1);

      const resultPromise = chat.requestConfirmation({
        id: "stop-voice",
        title: "Stop voice input",
      });
      await activeConfirmation(chat);
      await waitForUpdate(input);

      assertEqual(abortCount, 1);
      assertEqual(
        input.shadowRoot?.querySelector(".chat-input-listening-overlay"),
        null,
      );

      chat.clearConfirmations();
      await resultPromise;
    });
  } finally {
    if (previousDescriptor) {
      Object.defineProperty(window, "SpeechRecognition", previousDescriptor);
    } else {
      delete (window as Window & { SpeechRecognition?: unknown })
        .SpeechRecognition;
    }
  }
});

test("composer lifecycle: queued confirmations never flash the input", async () => {
  await withIsolatedChat(async (chat) => {
    const composer = composerRegion(chat);
    const input = defaultComposer(chat);
    const hiddenStates: boolean[] = [];
    const observer = new MutationObserver(() => {
      hiddenStates.push(composer.hidden);
    });
    observer.observe(composer, {
      attributes: true,
      attributeFilter: ["hidden"],
    });

    try {
      const firstPromise = chat.requestConfirmation({
        id: "stable-queue-1",
        title: "One",
      });
      const secondPromise = chat.requestConfirmation({
        id: "stable-queue-2",
        title: "Two",
      });
      const thirdPromise = chat.requestConfirmation({
        id: "stable-queue-3",
        title: "Three",
      });

      let confirmation = await activeConfirmation(chat);
      assertEqual(composer.hidden, true);
      assertEqual(defaultComposer(chat), input);

      confirmationButton(confirmation, "confirm").click();
      await firstPromise;
      confirmation = await activeConfirmation(chat);
      assertEqual(confirmationTitle(confirmation), "Two");
      assertEqual(composer.hidden, true);
      assertEqual(defaultComposer(chat), input);
      assert(
        hiddenStates.every(Boolean),
        "input should not become visible between queued requests",
      );

      confirmationButton(confirmation, "cancel").click();
      await secondPromise;
      confirmation = await activeConfirmation(chat);
      assertEqual(confirmationTitle(confirmation), "Three");
      assertEqual(composer.hidden, true);
      assertEqual(defaultComposer(chat), input);
      assert(
        hiddenStates.every(Boolean),
        "input should remain hidden until the queue is empty",
      );

      confirmationButton(confirmation, "confirm").click();
      await thirdPromise;
      await waitForUpdate(chat);
      await nextFrame();

      assertEqual(composer.hidden, false);
      assertEqual(defaultComposer(chat), input);
      assert(
        !isVisuallyHidden(input),
        "input should return after the final queued request",
      );
      assertEqual(hiddenStates.at(-1), false);
    } finally {
      observer.disconnect();
    }
  });
});

test("confirmation: Confirm and Cancel resolve the correct results", async () => {
  await withIsolatedChat(async (chat) => {
    const confirmPromise = chat.requestConfirmation({
      id: "decision-confirm",
      title: "Confirm this",
    });
    let confirmation = await activeConfirmation(chat);
    confirmationButton(confirmation, "confirm").click();
    const confirmed = await confirmPromise;
    assertDeepEqual(
      {
        id: confirmed.id,
        action: confirmed.action,
        confirmed: confirmed.confirmed,
      },
      { id: "decision-confirm", action: "confirm", confirmed: true },
    );

    const cancelPromise = chat.requestConfirmation({
      id: "decision-cancel",
      title: "Cancel this",
    });
    confirmation = await activeConfirmation(chat);
    confirmationButton(confirmation, "cancel").click();
    const cancelled = await cancelPromise;
    assertDeepEqual(
      {
        id: cancelled.id,
        action: cancelled.action,
        confirmed: cancelled.confirmed,
      },
      { id: "decision-cancel", action: "cancel", confirmed: false },
    );
  });
});

test("confirmation: Escape resolves the active request as cancel", async () => {
  await withIsolatedChat(async (chat) => {
    const resultPromise = chat.requestConfirmation({
      id: "escape",
      title: "Escape",
    });
    const confirmation = await activeConfirmation(chat);
    const section = confirmation.shadowRoot?.querySelector("section");
    assert(section, "confirmation section should be rendered");

    section.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );

    const result = await resultPromise;
    assertEqual(result.action, "cancel");
    assertEqual(result.confirmed, false);
  });
});

test("confirmation: Confirm button receives initial focus", async () => {
  await withIsolatedChat(async (chat) => {
    const resultPromise = chat.requestConfirmation({
      id: "focus",
      title: "Focus",
    });
    const confirmation = await activeConfirmation(chat);
    const confirmButton = confirmationButton(confirmation, "confirm");

    assertEqual(confirmation.shadowRoot?.activeElement, confirmButton);

    chat.clearConfirmations();
    await resultPromise;
  });
});

test("confirmation: each queued request refocuses the confirm action", async () => {
  await withIsolatedChat(async (chat) => {
    const firstPromise = chat.requestConfirmation({
      id: "focus-queue-1",
      title: "First focus",
    });
    const secondPromise = chat.requestConfirmation({
      id: "focus-queue-2",
      title: "Second focus",
    });

    let confirmation = await activeConfirmation(chat);
    const firstCancel = confirmationButton(confirmation, "cancel");
    firstCancel.focus();
    assertEqual(confirmation.shadowRoot?.activeElement, firstCancel);
    firstCancel.click();
    await firstPromise;

    confirmation = await activeConfirmation(chat);
    assertEqual(confirmationTitle(confirmation), "Second focus");
    assertEqual(
      confirmation.shadowRoot?.activeElement,
      confirmationButton(confirmation, "confirm"),
      "the next queued confirmation should focus its confirm action",
    );

    chat.clearConfirmations();
    await secondPromise;
  });
});

test("composer focus: custom interaction owns focus until confirmation takes over", async () => {
  await withIsolatedChat(async (chat) => {
    const controller = composerInteractionController(chat);
    const customPromise = controller.request({
      id: "custom-focus",
      kind: "x-focus-probe",
      ariaLabel: "Custom focus probe",
    });
    const confirmationPromise = chat.requestConfirmation({
      id: "after-custom-focus",
      title: "Focus after custom",
    });
    await waitForUpdate(chat);

    const interactionRegion = chat.shadowRoot?.querySelector(
      ".chat-composer-interaction",
    ) as HTMLElement | null;
    assert(interactionRegion, "interaction region should remain mounted");
    const customControl = document.createElement("button");
    customControl.textContent = "Custom control";
    interactionRegion.appendChild(customControl);
    customControl.focus();
    await nextFrame();
    assertEqual(
      chat.shadowRoot?.activeElement,
      customControl,
      "custom interaction should be able to choose its own initial focus",
    );

    const tabEvent = new KeyboardEvent("keydown", {
      key: "Tab",
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    customControl.dispatchEvent(tabEvent);
    assertEqual(
      tabEvent.defaultPrevented,
      false,
      "generic interactions should not receive a forced focus trap",
    );
    customControl.remove();

    assertEqual(controller.completeActive("custom-focus", undefined), true);
    await customPromise;
    const confirmation = await activeConfirmation(chat);
    assertEqual(confirmationTitle(confirmation), "Focus after custom");
    assertEqual(
      confirmation.shadowRoot?.activeElement,
      confirmationButton(confirmation, "confirm"),
    );

    chat.clearConfirmations();
    await confirmationPromise;
  });
});

test("composer interaction: slot is assigned only for an active custom request", async () => {
  await withIsolatedChat(async (chat) => {
    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    panel.textContent = "Custom interaction panel";
    chat.appendChild(panel);
    await nextFrame();

    const confirmationPromise = chat.requestConfirmation({
      id: "slot-confirmation",
      title: "Confirmation stays built in",
    });
    await activeConfirmation(chat);
    assertEqual(
      chat.shadowRoot?.querySelector('slot[name="composer-interaction"]'),
      null,
      "custom slot should not replace an active confirmation",
    );
    assert(
      isVisuallyHidden(panel),
      "custom panel should not render during confirmation",
    );

    chat.clearConfirmations();
    await confirmationPromise;

    const customPromise = chat.requestComposerInteraction({
      id: "slot-custom",
      kind: "x-form",
    });
    await waitForUpdate(chat);
    await nextFrame();

    const slot = chat.shadowRoot?.querySelector(
      'slot[name="composer-interaction"]',
    ) as HTMLSlotElement | null;
    assert(slot, "custom interaction slot should be rendered");
    assertDeepEqual(slot.assignedElements({ flatten: true }), [panel]);
    assert(
      !isVisuallyHidden(panel),
      "assigned custom interaction panel should be visible",
    );
    assertEqual(
      chat.shadowRoot?.querySelector(".chat-composer-interaction__fallback"),
      null,
      "assigned content should suppress the missing-renderer fallback",
    );
    assertEqual(chat.shadowRoot?.querySelector("i-chat-confirmation"), null);

    chat.cancelComposerInteraction("slot-custom");
    await customPromise;
  });
});

test("composer interaction: complete and cancel events settle the active request", async () => {
  await withIsolatedChat(async (chat) => {
    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    const action = document.createElement("button");
    panel.appendChild(action);
    chat.appendChild(panel);

    const completedPromise = chat.requestComposerInteraction({
      id: "slot-complete",
      kind: "x-form",
    });
    await waitForUpdate(chat);
    action.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "slot-complete", value: { submitted: true } },
        bubbles: true,
        composed: true,
      }),
    );
    const completed = await completedPromise;
    assertEqual(completed.status, "completed");
    assertDeepEqual(
      completed.status === "completed" ? completed.value : undefined,
      { submitted: true },
    );

    const cancelledPromise = chat.requestComposerInteraction({
      id: "slot-cancel",
      kind: "x-picker",
    });
    await waitForUpdate(chat);
    action.dispatchEvent(
      new CustomEvent("composer-interaction-cancel", {
        detail: { id: "slot-cancel" },
        bubbles: true,
        composed: true,
      }),
    );
    const cancelled = await cancelledPromise;
    assertEqual(cancelled.status, "cancelled");
    assertEqual(
      cancelled.status === "cancelled" ? cancelled.reason : undefined,
      "cancelled",
    );
  });
});

test("composer interaction: missing renderer shows a safe cancellable fallback", async () => {
  await withIsolatedChat(async (chat) => {
    const payloadMarker = "secret-payload-must-not-render";
    const warnings: string[] = [];
    const previousWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(" "));
    };

    try {
      const resultPromise = chat.requestComposerInteraction({
        id: "fallback-en",
        kind: "x-missing-renderer",
        payload: { secret: payloadMarker },
      });
      await waitForUpdate(chat);

      const fallback = chat.shadowRoot?.querySelector(
        ".chat-composer-interaction__fallback",
      ) as HTMLElement | null;
      assert(fallback, "missing renderer fallback should be rendered");
      assert(
        fallback.textContent?.includes("This interaction cannot be displayed."),
        "fallback should use the English message by default",
      );
      assert(
        !chat.shadowRoot?.textContent?.includes(payloadMarker),
        "fallback must not render the request payload",
      );

      chat.requestUpdate();
      await waitForUpdate(chat);
      chat.requestUpdate();
      await waitForUpdate(chat);
      assertEqual(
        warnings.length,
        1,
        "warning should be emitted once per request",
      );
      assert(
        !warnings.join(" ").includes(payloadMarker),
        "warning must not include the request payload",
      );

      const cancel = fallback.querySelector(
        ".chat-composer-interaction__fallback-cancel",
      ) as HTMLButtonElement | null;
      assert(cancel, "fallback Cancel button should be rendered");
      assertEqual(cancel.textContent?.trim(), "Cancel");
      cancel.click();

      const result = await resultPromise;
      assertEqual(result.status, "cancelled");
      assertEqual(
        result.status === "cancelled" ? result.reason : undefined,
        "cancelled",
      );
      await waitForUpdate(chat);
      assertEqual(chat.activeComposerInteraction, null);
      assertEqual(
        chat.shadowRoot?.querySelector(".chat-composer-interaction__fallback"),
        null,
      );
    } finally {
      console.warn = previousWarn;
    }
  });
});

test("composer interaction: fallback localizes to Chinese", async () => {
  await withIsolatedChat(async (chat) => {
    chat.config = { ...chat.config, locale: "zh-CN" };
    const resultPromise = chat.requestComposerInteraction({
      id: "fallback-zh",
      kind: "x-missing-renderer",
    });
    await waitForUpdate(chat);

    const fallback = chat.shadowRoot?.querySelector(
      ".chat-composer-interaction__fallback",
    ) as HTMLElement | null;
    assert(fallback, "Chinese fallback should be rendered");
    assert(
      fallback.textContent?.includes("无法显示此交互。"),
      "fallback should use the Chinese message",
    );
    const cancel = fallback.querySelector(
      ".chat-composer-interaction__fallback-cancel",
    ) as HTMLButtonElement | null;
    assert(cancel, "Chinese Cancel button should be rendered");
    assertEqual(cancel.textContent?.trim(), "取消");

    cancel.click();
    await resultPromise;
  });
});

test("composer interaction: dynamically assigned renderer replaces the fallback", async () => {
  await withIsolatedChat(async (chat) => {
    const resultPromise = chat.requestComposerInteraction({
      id: "fallback-dynamic",
      kind: "x-dynamic-renderer",
    });
    await waitForUpdate(chat);
    assert(
      chat.shadowRoot?.querySelector(".chat-composer-interaction__fallback"),
      "fallback should render before a renderer is assigned",
    );

    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    panel.textContent = "Dynamically assigned renderer";
    chat.appendChild(panel);
    await nextFrame();
    await waitForUpdate(chat);

    assertEqual(
      chat.shadowRoot?.querySelector(".chat-composer-interaction__fallback"),
      null,
      "fallback should disappear after renderer assignment",
    );
    assert(
      !isVisuallyHidden(panel),
      "dynamically assigned renderer should be visible",
    );

    chat.cancelComposerInteraction("fallback-dynamic");
    await resultPromise;
  });
});

test("composer interaction: stale and outside events cannot settle the active request", async () => {
  await withIsolatedChat(async (chat) => {
    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    const action = document.createElement("button");
    panel.appendChild(action);
    chat.appendChild(panel);

    const firstPromise = chat.requestComposerInteraction({
      id: "slot-active",
      kind: "x-form",
    });
    const secondPromise = chat.requestComposerInteraction({
      id: "slot-queued",
      kind: "x-picker",
    });
    await waitForUpdate(chat);

    const messageBody = chat.shadowRoot?.querySelector(".chat-body");
    assert(messageBody, "chat body should be rendered");
    messageBody.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "slot-active", value: "outside" },
        bubbles: true,
        composed: true,
      }),
    );
    assertEqual(chat.activeComposerInteraction?.id, "slot-active");

    action.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "slot-active", value: "not-composed" },
        bubbles: true,
        composed: false,
      }),
    );
    assertEqual(chat.activeComposerInteraction?.id, "slot-active");

    action.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "slot-active", value: "not-bubbling" },
        bubbles: false,
        composed: true,
      }),
    );
    assertEqual(chat.activeComposerInteraction?.id, "slot-active");

    action.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "slot-queued", value: "stale" },
        bubbles: true,
        composed: true,
      }),
    );
    assertEqual(chat.activeComposerInteraction?.id, "slot-active");

    action.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "slot-active", value: "accepted" },
        bubbles: true,
        composed: true,
      }),
    );
    const first = await firstPromise;
    assertEqual(
      first.status === "completed" ? first.value : undefined,
      "accepted",
    );
    await waitForUpdate(chat);
    assertEqual(chat.activeComposerInteraction?.id, "slot-queued");

    action.dispatchEvent(
      new CustomEvent("composer-interaction-cancel", {
        detail: { id: "slot-active" },
        bubbles: true,
        composed: true,
      }),
    );
    assertEqual(chat.activeComposerInteraction?.id, "slot-queued");

    action.dispatchEvent(
      new CustomEvent("composer-interaction-cancel", {
        detail: { id: "slot-queued" },
        bubbles: true,
        composed: true,
      }),
    );
    const second = await secondPromise;
    assertEqual(second.status, "cancelled");
  });
});

test("mixed queue: renders confirmation A, custom B, then confirmation C", async () => {
  await withIsolatedChat(async (chat) => {
    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    const complete = document.createElement("button");
    complete.textContent = "Complete custom";
    panel.appendChild(complete);
    chat.appendChild(panel);

    const confirmationChanges: ChatConfirmationChangeDetail[] = [];
    chat.addEventListener("confirmation-change", (event) => {
      confirmationChanges.push(
        (event as CustomEvent<ChatConfirmationChangeDetail>).detail,
      );
    });

    const firstPromise = chat.requestConfirmation({
      id: "mixed-confirmation-a",
      title: "Confirmation A",
    });
    const customPromise = chat.requestComposerInteraction({
      id: "mixed-custom-b",
      kind: "x-form",
    });
    const thirdPromise = chat.requestConfirmation({
      id: "mixed-confirmation-c",
      title: "Confirmation C",
    });

    let confirmation = await activeConfirmation(chat);
    assertEqual(confirmationTitle(confirmation), "Confirmation A");
    confirmationButton(confirmation, "confirm").click();
    const first = await firstPromise;
    assertEqual(first.action, "confirm");

    await waitForUpdate(chat);
    await nextFrame();
    assertEqual(chat.activeComposerInteraction?.id, "mixed-custom-b");
    assert(
      !isVisuallyHidden(panel),
      "custom panel should render between the two confirmations",
    );
    assertEqual(chat.shadowRoot?.querySelector("i-chat-confirmation"), null);
    assertEqual(confirmationChanges.at(-1)?.active, null);
    assertDeepEqual(
      confirmationChanges.at(-1)?.queue.map((request) => request.id),
      ["mixed-confirmation-c"],
    );

    complete.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "mixed-custom-b", value: { submitted: true } },
        bubbles: true,
        composed: true,
      }),
    );
    const custom = await customPromise;
    assertEqual(custom.status, "completed");

    confirmation = await activeConfirmation(chat);
    assertEqual(confirmationTitle(confirmation), "Confirmation C");
    confirmationButton(confirmation, "cancel").click();
    const third = await thirdPromise;
    assertEqual(third.action, "cancel");
    assertEqual(chat.activeComposerInteraction, null);
  });
});

test("mixed queue: clearConfirmations preserves the custom request", async () => {
  await withIsolatedChat(async (chat) => {
    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    panel.textContent = "Preserved custom request";
    chat.appendChild(panel);

    const confirmationChanges: ChatConfirmationChangeDetail[] = [];
    chat.addEventListener("confirmation-change", (event) => {
      confirmationChanges.push(
        (event as CustomEvent<ChatConfirmationChangeDetail>).detail,
      );
    });

    const firstPromise = chat.requestConfirmation({
      id: "clear-confirmation-a",
      title: "Clear A",
    });
    const customPromise = chat.requestComposerInteraction({
      id: "preserve-custom-b",
      kind: "x-form",
    });
    const thirdPromise = chat.requestConfirmation({
      id: "clear-confirmation-c",
      title: "Clear C",
    });
    await activeConfirmation(chat);

    chat.clearConfirmations();
    const [first, third] = await Promise.all([firstPromise, thirdPromise]);
    assertDeepEqual(
      [first, third].map((result) => result.action),
      ["cancel", "cancel"],
    );
    await waitForUpdate(chat);
    assertEqual(chat.activeComposerInteraction?.id, "preserve-custom-b");
    assertEqual(confirmationChanges.at(-1)?.active, null);
    assertDeepEqual(confirmationChanges.at(-1)?.queue, []);
    assert(
      !isVisuallyHidden(panel),
      "clearConfirmations should leave the custom renderer visible",
    );

    assertEqual(
      chat.completeComposerInteraction("preserve-custom-b", "done"),
      true,
    );
    const custom = await customPromise;
    assertEqual(custom.status, "completed");
  });
});

test("mixed queue: clearComposerInteractions settles the entire queue", async () => {
  await withIsolatedChat(async (chat) => {
    const firstPromise = chat.requestConfirmation({
      id: "clear-all-confirmation-a",
      title: "Clear all A",
    });
    const customPromise = chat.requestComposerInteraction({
      id: "clear-all-custom-b",
      kind: "x-form",
    });
    const thirdPromise = chat.requestConfirmation({
      id: "clear-all-confirmation-c",
      title: "Clear all C",
    });
    await activeConfirmation(chat);

    assertEqual(chat.clearComposerInteractions(), 3);
    const [first, custom, third] = await Promise.all([
      firstPromise,
      customPromise,
      thirdPromise,
    ]);

    assertEqual(first.action, "cancel");
    assertEqual(third.action, "cancel");
    assertEqual(custom.status, "cancelled");
    assertEqual(
      custom.status === "cancelled" ? custom.reason : undefined,
      "cleared",
    );
    assertEqual(chat.activeComposerInteraction, null);
  });
});

test("mixed queue: custom interaction completes while busy and blocks send", async () => {
  await withIsolatedChat(async (chat) => {
    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    const complete = document.createElement("button");
    panel.appendChild(complete);
    chat.appendChild(panel);

    chat.addMessage({
      id: "mixed-busy-message",
      role: "assistant",
      streaming: true,
      parts: [],
    });
    assertEqual(chat.busy, true);

    const busyPromise = chat.requestComposerInteraction({
      id: "mixed-busy-custom",
      kind: "x-form",
    });
    await waitForUpdate(chat);
    complete.dispatchEvent(
      new CustomEvent("composer-interaction-complete", {
        detail: { id: "mixed-busy-custom", value: "completed-while-busy" },
        bubbles: true,
        composed: true,
      }),
    );
    const busyResult = await busyPromise;
    assertEqual(busyResult.status, "completed");
    assertEqual(chat.busy, true);

    chat.updateMessage("mixed-busy-message", { streaming: false });
    assertEqual(chat.busy, false);

    const sends: string[] = [];
    chat.addEventListener("send", (event) => {
      sends.push((event as CustomEvent<{ content: string }>).detail.content);
    });
    const blockingPromise = chat.requestComposerInteraction({
      id: "mixed-block-send",
      kind: "x-picker",
    });
    await waitForUpdate(chat);
    await invokeSend(chat, "must remain blocked");
    assertDeepEqual(sends, []);

    chat.cancelComposerInteraction("mixed-block-send");
    await blockingPromise;
  });
});

test("mixed queue: async beforeSend rechecks a custom interaction", async () => {
  await withIsolatedChat(async (chat) => {
    const panel = document.createElement("div");
    panel.slot = "composer-interaction";
    panel.textContent = "Opened during middleware";
    chat.appendChild(panel);

    const entered = deferred();
    const release = deferred();
    const sends: string[] = [];
    chat.use({
      name: "custom-interaction-before-send",
      async beforeSend(content) {
        entered.resolve();
        await release.promise;
        return content;
      },
    });
    chat.addEventListener("send", (event) => {
      sends.push((event as CustomEvent<{ content: string }>).detail.content);
    });

    const sendPromise = invokeSend(chat, "pending custom check");
    await entered.promise;
    assertEqual(chat.busy, true);

    const customPromise = chat.requestComposerInteraction({
      id: "mixed-during-before-send",
      kind: "x-form",
    });
    await waitForUpdate(chat);

    release.resolve();
    await sendPromise;
    assertDeepEqual(sends, []);
    assertEqual(chat.busy, false);
    assertEqual(chat.activeComposerInteraction?.id, "mixed-during-before-send");

    chat.cancelComposerInteraction("mixed-during-before-send");
    await customPromise;
  });
});

test("composer focus: clearing the queue restores the default input", async () => {
  await withIsolatedChat(async (chat) => {
    const input = defaultComposer(chat);
    await waitForUpdate(input);
    const textarea = input.shadowRoot?.querySelector(
      ".chat-input-textarea",
    ) as HTMLTextAreaElement | null;
    assert(textarea, "default composer textarea should be rendered");

    const firstPromise = chat.requestConfirmation({
      id: "restore-focus-1",
      title: "Restore one",
    });
    const secondPromise = chat.requestConfirmation({
      id: "restore-focus-2",
      title: "Restore two",
    });
    await activeConfirmation(chat);

    chat.clearConfirmations();
    await Promise.all([firstPromise, secondPromise]);
    await waitForUpdate(chat);
    await waitForUpdate(input);
    await nextFrame();

    assertEqual(chat.shadowRoot?.activeElement, input);
    assertEqual(input.shadowRoot?.activeElement, textarea);
  });
});

test("confirmation: Tab and Shift+Tab remain inside the dialog", async () => {
  await withIsolatedChat(async (chat) => {
    const resultPromise = chat.requestConfirmation({
      id: "focus-trap",
      title: "Focus trap",
    });
    const confirmation = await activeConfirmation(chat);
    const cancelButton = confirmationButton(confirmation, "cancel");
    const confirmButton = confirmationButton(confirmation, "confirm");

    confirmButton.focus();
    confirmButton.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Tab",
        bubbles: true,
        cancelable: true,
      }),
    );
    assertEqual(
      confirmation.shadowRoot?.activeElement,
      cancelButton,
      "Tab from the last control should wrap to the first control",
    );

    cancelButton.focus();
    cancelButton.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Tab",
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    assertEqual(
      confirmation.shadowRoot?.activeElement,
      confirmButton,
      "Shift+Tab from the first control should wrap to the last control",
    );

    chat.clearConfirmations();
    await resultPromise;
  });
});

test("confirmation: structured Details remains reachable inside the focus trap", async () => {
  await withIsolatedChat(async (chat) => {
    const resultPromise = chat.requestConfirmation({
      id: "focus-trap-details",
      title: "Focus trap details",
      details: { path: "/tmp/report.json" },
    });
    const confirmation = await activeConfirmation(chat);
    const summary = confirmation.shadowRoot?.querySelector(
      "summary",
    ) as HTMLElement | null;
    assert(summary, "structured confirmation details should render a summary");
    const confirmButton = confirmationButton(confirmation, "confirm");

    confirmButton.focus();
    confirmButton.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Tab",
        bubbles: true,
        cancelable: true,
      }),
    );
    assertEqual(
      confirmation.shadowRoot?.activeElement,
      summary,
      "Tab from the last action should wrap to the Details summary",
    );

    summary.focus();
    summary.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Tab",
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    assertEqual(
      confirmation.shadowRoot?.activeElement,
      confirmButton,
      "Shift+Tab from Details should wrap to the last action",
    );

    chat.clearConfirmations();
    await resultPromise;
  });
});

test("confirmation: three requests render in strict FIFO order", async () => {
  await withIsolatedChat(async (chat) => {
    const firstPromise = chat.requestConfirmation({
      id: "fifo-1",
      title: "One",
    });
    const secondPromise = chat.requestConfirmation({
      id: "fifo-2",
      title: "Two",
    });
    const thirdPromise = chat.requestConfirmation({
      id: "fifo-3",
      title: "Three",
    });

    let confirmation = await activeConfirmation(chat);
    assertEqual(confirmationTitle(confirmation), "One");
    confirmationButton(confirmation, "confirm").click();
    const first = await firstPromise;

    confirmation = await activeConfirmation(chat);
    assertEqual(confirmationTitle(confirmation), "Two");
    confirmationButton(confirmation, "cancel").click();
    const second = await secondPromise;

    confirmation = await activeConfirmation(chat);
    assertEqual(confirmationTitle(confirmation), "Three");
    confirmationButton(confirmation, "confirm").click();
    const third = await thirdPromise;

    assertDeepEqual(
      [first, second, third].map(({ id, action }) => ({ id, action })),
      [
        { id: "fifo-1", action: "confirm" },
        { id: "fifo-2", action: "cancel" },
        { id: "fifo-3", action: "confirm" },
      ],
    );
  });
});

test("confirmation: an active request blocks ordinary send", async () => {
  await withIsolatedChat(async (chat) => {
    const sends: string[] = [];
    chat.addEventListener("send", (event) => {
      sends.push((event as CustomEvent<{ content: string }>).detail.content);
    });

    const resultPromise = chat.requestConfirmation({
      id: "block-send",
      title: "Block send",
    });
    await activeConfirmation(chat);

    await invokeSend(chat, "must not send");
    assertDeepEqual(sends, []);

    chat.clearConfirmations();
    await resultPromise;
  });
});

test("confirmation: opening and closing does not change busy", async () => {
  await withIsolatedChat(async (chat) => {
    const busyChanges: boolean[] = [];
    chat.addEventListener("busy-change", (event) => {
      busyChanges.push((event as CustomEvent<{ busy: boolean }>).detail.busy);
    });

    const resultPromise = chat.requestConfirmation({
      id: "busy-independent",
      title: "Busy independent",
    });
    const confirmation = await activeConfirmation(chat);
    assertEqual(chat.busy, false);

    confirmationButton(confirmation, "cancel").click();
    await resultPromise;
    await waitForUpdate(chat);

    assertEqual(chat.busy, false);
    assertDeepEqual(busyChanges, []);
  });
});

test("confirmation: async beforeSend rechecks active request", async () => {
  await withIsolatedChat(async (chat) => {
    const entered = deferred();
    const release = deferred();
    const sends: string[] = [];
    const busyChanges: boolean[] = [];

    chat.use({
      name: "confirmation-before-send",
      async beforeSend(content) {
        entered.resolve();
        await release.promise;
        return content;
      },
    });
    chat.addEventListener("send", (event) => {
      sends.push((event as CustomEvent<{ content: string }>).detail.content);
    });
    chat.addEventListener("busy-change", (event) => {
      busyChanges.push((event as CustomEvent<{ busy: boolean }>).detail.busy);
    });

    const sendPromise = invokeSend(chat, "pending");
    await entered.promise;
    assertEqual(chat.busy, true);

    const confirmationPromise = chat.requestConfirmation({
      id: "during-before-send",
      title: "Opened while waiting",
    });
    await activeConfirmation(chat);

    release.resolve();
    await sendPromise;

    assertDeepEqual(sends, []);
    assertEqual(chat.busy, false);
    assertDeepEqual(busyChanges, [true, false]);

    chat.clearConfirmations();
    const result: ChatConfirmationResult = await confirmationPromise;
    assertEqual(result.action, "cancel");
  });
});

// 7. DOM attributes
test("dom: data-message-id and data-part-id are present", async () => {
  const chat = createChat();
  chat.addMessage({
    id: "attr-test",
    role: "assistant",
    parts: [{ type: "text", id: "attr-part", text: "hi" }],
  });
  await waitForUpdate(chat);
  // Give the nested shadow DOM time to render
  await new Promise((r) => setTimeout(r, 100));

  const messagesEl = chat.shadowRoot?.querySelector(
    "i-chat-messages",
  ) as HTMLElement | null;
  assert(messagesEl, "i-chat-messages should be present");

  const msgEl = messagesEl?.shadowRoot?.querySelector(
    '[data-message-id="attr-test"]',
  ) as HTMLElement | null;
  assert(msgEl, "message element should have data-message-id");
});

// 8. Streaming → terminal render
//
// Regression: the shared `partId` markdown cache used to short-circuit the
// terminal render and morph the caller's `previousHtml` back into the DOM.
// During streaming that baseline is the light render of the text revealed so
// far, so a second message with the same part id and identical text stayed
// pinned to the truncated typewriter output.

const TERMINAL_TAIL = "TAIL-MARKER-END";

/** Long enough that the typewriter is still far behind when the run completes. */
const TERMINAL_BODY =
  Array.from(
    { length: 120 },
    (_, i) => `Paragraph ${i} with enough text to outpace the typewriter.`,
  ).join("\n\n") + `\n\n${TERMINAL_TAIL}`;

function createDetachedChat(): Chat {
  const container = document.createElement("div");
  container.style.display = "none";
  document.body.appendChild(container);
  const el = document.createElement("i-chat") as Chat;
  container.appendChild(el);
  return el;
}

/** Walk nested shadow roots — the text part lives several levels deep. */
function deepQuery(
  root: Document | ShadowRoot | Element,
  selector: string,
): Element | null {
  const direct = root.querySelector(selector);
  if (direct) return direct;
  for (const el of root.querySelectorAll("*")) {
    const shadow = (el as Element & { shadowRoot?: ShadowRoot | null })
      .shadowRoot;
    if (!shadow) continue;
    const found = deepQuery(shadow, selector);
    if (found) return found;
  }
  return null;
}

function renderedPartText(
  chat: Chat,
  messageId: string,
  partId: string,
): string {
  const msgEl = deepQuery(chat.shadowRoot!, `[data-message-id="${messageId}"]`);
  assert(msgEl, `message ${messageId} should be rendered`);
  const contentEl = deepQuery(
    msgEl!.shadowRoot ?? msgEl!,
    `div.content[data-part-id="${partId}"]`,
  );
  assert(contentEl, `text part ${partId} of ${messageId} should be rendered`);
  return contentEl!.textContent ?? "";
}

async function streamThenComplete(
  chat: Chat,
  messageId: string,
  partId: string,
): Promise<void> {
  chat.addMessage({
    id: messageId,
    role: "assistant",
    streaming: true,
    parts: [
      { type: "text", id: partId, text: TERMINAL_BODY, status: "streaming" },
    ],
  });
  await waitForUpdate(chat);
  // Let the typewriter reveal only a few characters, so the streaming light
  // render in the DOM is a strict prefix of the full body.
  await new Promise((r) => setTimeout(r, 60));

  chat.updatePart(messageId, partId, { status: "complete" });
  chat.updateMessage(messageId, { streaming: false });
  await waitForUpdate(chat);
  await new Promise((r) => setTimeout(r, 60));
}

test("render: terminal render replaces the partial streaming output", async () => {
  const chat = createDetachedChat();
  await waitForUpdate(chat);

  // First run populates the shared markdown cache for this part id.
  await streamThenComplete(chat, "terminal-1", "terminal-content");
  const first = renderedPartText(chat, "terminal-1", "terminal-content");
  assert(
    first.includes(TERMINAL_TAIL),
    `first message should render the full body, got ${first.length} chars`,
  );

  // Second run reuses the part id with byte-identical text — the cache hits.
  await streamThenComplete(chat, "terminal-2", "terminal-content");
  const second = renderedPartText(chat, "terminal-2", "terminal-content");
  assert(
    second.includes(TERMINAL_TAIL),
    `second message should render the full body, got ${second.length} chars`,
  );
});

function attachmentTransfer(files: File[], text?: string): DataTransfer {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  if (text !== undefined) transfer.setData("text/plain", text);
  return transfer;
}

function pasteAttachments(
  textarea: HTMLTextAreaElement,
  clipboardData: DataTransfer,
): boolean {
  return textarea.dispatchEvent(
    new ClipboardEvent("paste", {
      clipboardData,
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
}

test("attachments: picker and paste share limits and localize individual rejections", async () => {
  await withIsolatedChat(async (chat) => {
    assert(
      !defaultComposer(chat).shadowRoot!.querySelector('input[type="file"]'),
    );
    chat.enableAttachments = true;
    chat.attachmentOptions = {
      accept: "image/*, .PDF",
      maxFileBytes: 4,
      maxFiles: 2,
    };
    chat.config = { locale: "zh-CN" };
    chat.dir = "rtl";
    await chat.updateComplete;
    const input = defaultComposer(chat);
    await input.updateComplete;
    const root = input.shadowRoot!;
    const picker = root.querySelector<HTMLInputElement>('input[type="file"]')!;
    const textarea = root.querySelector("textarea")!;
    const selected = new File(["1234"], "ملف.PDF");
    const oversize = new File(["12345"], "too-big.pdf");
    picker.files = attachmentTransfer([oversize, selected]).files;
    picker.dispatchEvent(new Event("change"));
    await input.updateComplete;
    const status = root.querySelector('[role="status"]')!;
    assert(status.textContent?.includes("too-big.pdf 超出单文件大小限制"));
    assertEqual(picker.value, "");

    const badImage = new File(["no"], "截图.png", { type: "image/png" });
    const badType = new File(["x"], "<a>.txt", { type: "text/plain" });
    const extra = new File(["x"], "extra.pdf");
    assert(
      pasteAttachments(
        textarea,
        attachmentTransfer([badImage, badType, extra], "draft text"),
      ),
    );
    assert(pasteAttachments(textarea, attachmentTransfer([], "plain text")));
    await input.updateComplete;

    const list = root.querySelector(".chat-input-attachments")!;
    assertEqual(list.getAttribute("aria-label"), "待发送附件");
    assert(
      list.compareDocumentPosition(textarea) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    assertDeepEqual(
      Array.from(list.querySelectorAll("bdi"), (name) => name.textContent),
      ["ملف.PDF", "截图.png"],
    );
    assert(status.textContent?.includes("不支持 <a>.txt 的文件类型"));
    assert(status.textContent?.includes("附件数量上限为 2"));
    assert(!status.querySelector("a"));

    const image = list.querySelector("img")!;
    assert(image.src.startsWith("blob:"));
    const previewUrl = image.src;
    image.dispatchEvent(new Event("error"));
    await input.updateComplete;
    assert(!list.querySelector("img"));
    assert(list.textContent?.includes("截图.png"));
    assertEqual(
      await fetch(previewUrl).then(
        () => true,
        () => false,
      ),
      false,
    );

    chat.config = {
      locale: "fr",
      labels: {
        composer: {
          attachFiles: "Joindre",
          removeAttachment: "Supprimer {name}",
        },
      },
    };
    await chat.updateComplete;
    await input.updateComplete;
    assertEqual(
      root.querySelector(".chat-input-attach")!.getAttribute("aria-label"),
      "Joindre",
    );
    assertEqual(list.getAttribute("aria-label"), "Pending attachments");
    const remove = list.querySelector<HTMLButtonElement>("button")!;
    assertEqual(remove.getAttribute("aria-label"), "Supprimer ملف.PDF");
    remove.focus();
    remove.click();
    await input.updateComplete;
    assertEqual(root.activeElement, list.querySelector("button"));
    assertEqual(list.querySelectorAll("li").length, 1);
  });
});

test("attachments: asynchronous middleware retains drafts until a successful handoff", async () => {
  await withIsolatedChat(async (chat) => {
    chat.enableAttachments = true;
    await chat.updateComplete;
    const input = defaultComposer(chat);
    await input.updateComplete;
    const root = input.shadowRoot!;
    const textarea = root.querySelector("textarea")!;
    const send = root.querySelector<HTMLButtonElement>(".chat-input-send")!;
    const transfer = attachmentTransfer([new File(["file"], "report.txt")]);
    assert(
      !pasteAttachments(textarea, transfer),
      "file-only paste should handle the default action",
    );
    input.setValue("original");
    await input.updateComplete;

    const entered = deferred();
    const release = deferred();
    const sent: ChatSendDetail[] = [];
    let calls = 0;
    chat.addEventListener("send", (event) =>
      sent.push((event as CustomEvent<ChatSendDetail>).detail),
    );
    chat.use({
      name: "attachment-middleware",
      async beforeSend(content) {
        calls++;
        if (calls === 1) return null;
        if (calls === 2) throw new Error("middleware failed");
        entered.resolve();
        await release.promise;
        return `Processed ${content}`;
      },
    });

    send.click();
    await nextFrame();
    assertEqual(sent.length, 0);
    assertEqual(textarea.value, "original");
    assert(root.querySelector(".chat-input-attachment"));
    send.click();
    await nextFrame();
    assert(
      root
        .querySelector('[role="status"]')!
        .textContent?.includes("Could not send"),
    );
    assert(root.querySelector(".chat-input-attachment"));

    send.click();
    await entered.promise;
    await input.updateComplete;
    assert(chat.busy && send.disabled);
    send.click();
    input.setValue("next draft");
    release.resolve();
    await nextFrame();
    assertEqual(calls, 3);
    assertEqual(sent.length, 1);
    assertEqual(sent[0].content, "Processed original");
    assertEqual(sent[0].files?.[0], transfer.files[0]);
    assertEqual(textarea.value, "next draft");
    assert(!root.querySelector(".chat-input-attachment"));
    assert(!chat.busy);
  });
});

test("attachments: switching conversations aborts the old draft and lets the next one send", async () => {
  await withIsolatedChat(async (chat) => {
    chat.setAttribute("conversation-id", "a");
    chat.enableAttachments = true;
    await chat.updateComplete;
    assertEqual(chat.conversationId, "a");
    const input = defaultComposer(chat);
    await input.updateComplete;
    const root = input.shadowRoot!;
    const textarea = root.querySelector("textarea")!;
    const send = root.querySelector<HTMLButtonElement>(".chat-input-send")!;

    const oldGate = deferred();
    const newGate = deferred();
    const oldPicker =
      root.querySelector<HTMLInputElement>('input[type="file"]')!;
    const contexts: ChatBeforeSendContext[] = [];
    const reachedSecondHook: (string | undefined)[] = [];
    const sent: ChatSendDetail[] = [];
    chat.use({
      name: "validate-for-conversation",
      async beforeSend(content, context) {
        contexts.push(context);
        await (context.conversationId === "a"
          ? oldGate.promise
          : newGate.promise);
        return content;
      },
    });
    chat.use({
      name: "after-validation",
      beforeSend(content, context) {
        reachedSecondHook.push(context.conversationId);
        return content;
      },
    });
    chat.addEventListener("send", (event) =>
      sent.push((event as CustomEvent<ChatSendDetail>).detail),
    );

    pasteAttachments(textarea, attachmentTransfer([new File(["a"], "a.txt")]));
    input.setValue("Draft for A");
    await input.updateComplete;
    send.click();
    chat.messages = [textMsg("a-history", "Same conversation")];
    chat.conversationId = "a";
    await chat.updateComplete;
    await input.updateComplete;
    assert(root.querySelector(".chat-input-attachment"));
    assert(
      !contexts[0].signal.aborted,
      "same-conversation history updates should keep the draft",
    );

    chat.conversationId = "b";
    chat.messages = [textMsg("b-history", "New conversation")];
    oldPicker.files = attachmentTransfer([
      new File(["late"], "late-a.txt"),
    ]).files;
    oldPicker.dispatchEvent(new Event("change"));
    assert(contexts[0].signal.aborted);
    assert(!chat.busy);
    await chat.updateComplete;
    await input.updateComplete;
    assert(!root.querySelector(".chat-input-attachment"));
    assert(root.querySelector('input[type="file"]') !== oldPicker);
    assertEqual(textarea.value, "");

    pasteAttachments(textarea, attachmentTransfer([new File(["b"], "b.txt")]));
    await input.updateComplete;
    send.click();
    assertEqual(contexts[1].conversationId, "b");
    oldGate.resolve();
    await nextFrame();
    assert(chat.busy, "old middleware must not unlock the new submission");
    assertEqual(sent.length, 0);
    assertDeepEqual(reachedSecondHook, []);

    newGate.resolve();
    await nextFrame();
    assertDeepEqual(reachedSecondHook, ["b"]);
    assertDeepEqual(
      sent.map(({ content, files }) => ({
        content,
        names: files?.map((file) => file.name),
      })),
      [{ content: "", names: ["b.txt"] }],
    );
    assert(!chat.busy);
  });
});

test("attachments: clear abandons an in-flight file submission and keeps the text draft", async () => {
  await withIsolatedChat(async (chat) => {
    chat.enableAttachments = true;
    await chat.updateComplete;
    const input = defaultComposer(chat);
    await input.updateComplete;
    const root = input.shadowRoot!;
    let signal: AbortSignal | undefined;
    let reject: (reason: Error) => void = () => {};
    const validation = new Promise<string>((_, fail) => {
      reject = fail;
    });
    chat.use({
      name: "pending-file",
      beforeSend(_, context) {
        signal = context.signal;
        return validation;
      },
    });
    let sends = 0;
    chat.addEventListener("send", () => sends++);

    const textarea = root.querySelector("textarea")!;
    pasteAttachments(
      textarea,
      attachmentTransfer([new File(["draft"], "draft.txt")]),
    );
    await input.updateComplete;
    root.querySelector<HTMLButtonElement>(".chat-input-send")!.click();
    input.setValue("Keep this draft");
    chat.clear();
    assert(signal?.aborted);
    assert(!chat.busy);
    reject(new Error("Old file validation failed"));
    await nextFrame();
    assert(!root.querySelector(".chat-input-attachment"));
    assert(
      !root
        .querySelector('[role="status"]')!
        .textContent?.includes("Could not send"),
    );
    assertEqual(textarea.value, "Keep this draft");
    assertEqual(sends, 0);
  });
});

test("clear: resetting the composer is opt-in and aborts a pending text submission", async () => {
  await withIsolatedChat(async (chat) => {
    const input = defaultComposer(chat);
    await input.updateComplete;
    const root = input.shadowRoot!;
    const textarea = root.querySelector("textarea")!;
    const send = root.querySelector<HTMLButtonElement>(".chat-input-send")!;
    const pending = new Map<
      string,
      { finish: () => void; signal: AbortSignal }
    >();
    const sent: ChatSendDetail[] = [];
    chat.use({
      name: "deferred-text-validation",
      async beforeSend(content, { signal }) {
        const gate = deferred();
        pending.set(content, { finish: gate.resolve, signal });
        await gate.promise;
        return content;
      },
    });
    chat.addEventListener("send", (event) =>
      sent.push((event as CustomEvent<ChatSendDetail>).detail),
    );

    chat.addMessage(textMsg("history", "History"));
    input.setValue("first submission");
    await input.updateComplete;
    send.click();
    input.setValue("text draft");
    chat.clear();
    assertEqual(chat.messages.length, 0);
    assertEqual(textarea.value, "text draft");
    assert(chat.busy && !pending.get("first submission")!.signal.aborted);
    pending.get("first submission")!.finish();
    await nextFrame();
    assertDeepEqual(sent, [{ content: "first submission" }]);

    chat.addMessage(textMsg("new-history", "More history"));
    send.click();
    input.setValue("discard this draft");
    chat.clear({ resetComposer: true });
    assertEqual(chat.messages.length, 0);
    assertEqual(textarea.value, "");
    assert(pending.get("text draft")!.signal.aborted);
    assert(!chat.busy);

    input.setValue("new conversation");
    await chat.updateComplete;
    await input.updateComplete;
    send.click();
    pending.get("text draft")!.finish();
    await nextFrame();
    assert(chat.busy, "the old validation must not unlock a new submission");
    assertDeepEqual(sent, [{ content: "first submission" }]);
    pending.get("new conversation")!.finish();
    await nextFrame();
    assertDeepEqual(sent, [
      { content: "first submission" },
      { content: "new conversation" },
    ]);
    assert(!chat.busy);
  });
});

test("attachments: beforeSend validates file-only drafts and still transforms plain text", async () => {
  await withIsolatedChat(async (chat) => {
    chat.enableAttachments = true;
    await chat.updateComplete;
    const input = defaultComposer(chat);
    await input.updateComplete;
    const root = input.shadowRoot!;
    const textarea = root.querySelector("textarea")!;
    const send = root.querySelector<HTMLButtonElement>(".chat-input-send")!;
    const validated: { content: string; names: string[] }[] = [];
    const sent: ChatSendDetail[] = [];
    chat.use({
      name: "legacy-text-hook",
      beforeSend: (content) => content.toUpperCase(),
    });
    chat.use({
      name: "validate-files",
      beforeSend(content, { files }) {
        validated.push({ content, names: files.map((file) => file.name) });
        return files.some((file) => file.name === "reject.txt")
          ? null
          : content;
      },
    });
    chat.addEventListener("send", (event) =>
      sent.push((event as CustomEvent<ChatSendDetail>).detail),
    );

    pasteAttachments(
      textarea,
      attachmentTransfer([new File(["bad"], "reject.txt")]),
    );
    await input.updateComplete;
    send.click();
    await nextFrame();
    assertEqual(sent.length, 0);
    assert(root.querySelector(".chat-input-attachment"));
    root
      .querySelector<HTMLButtonElement>(".chat-input-attachment-remove")!
      .click();

    pasteAttachments(
      textarea,
      attachmentTransfer([new File(["ok"], "allow.txt")]),
    );
    await input.updateComplete;
    send.click();
    await nextFrame();
    assertEqual(sent[0].content, "");
    assertEqual(sent[0].files?.[0].name, "allow.txt");

    input.setValue("plain text");
    await input.updateComplete;
    send.click();
    await nextFrame();
    assertDeepEqual(sent[1], { content: "PLAIN TEXT" });
    assertDeepEqual(validated, [
      { content: "", names: ["reject.txt"] },
      { content: "", names: ["allow.txt"] },
      { content: "PLAIN TEXT", names: [] },
    ]);
  });
});

test("attachments: standalone composer sends files without text and cleans up on disconnect", async () => {
  const input = document.createElement("i-chat-input");
  input.setAttribute("enable-attachments", "");
  document.body.append(input);
  try {
    await input.updateComplete;
    const root = input.shadowRoot!;
    const textarea = root.querySelector("textarea")!;
    const send = root.querySelector<HTMLButtonElement>(".chat-input-send")!;
    const files = Array.from(
      { length: 6 },
      (_, index) =>
        new File(
          [index ? "x" : new Uint8Array(5 * 1024 * 1024 + 1)],
          `${index}.bin`,
        ),
    );
    pasteAttachments(textarea, attachmentTransfer(files));
    await input.updateComplete;
    const sent = new Promise<ChatSendDetail>((resolve) =>
      input.addEventListener(
        "send",
        (event) => {
          resolve((event as CustomEvent<ChatSendDetail>).detail);
        },
        { once: true },
      ),
    );
    assert(!send.disabled);
    send.click();
    const detail = await sent;
    assertEqual(detail.content, "");
    assertDeepEqual(
      detail.files?.map((file) => file.name),
      files.map((file) => file.name),
    );
    await input.updateComplete;
    assert(!root.querySelector(".chat-input-attachment"));

    pasteAttachments(
      textarea,
      attachmentTransfer([new File(["old"], "old.txt")]),
    );
    input.setValue("Old draft");
    await input.updateComplete;
    assert(root.querySelector(".chat-input-attachment"));
    input.conversationId = "next";
    await input.updateComplete;
    assert(!root.querySelector(".chat-input-attachment"));
    assertEqual(textarea.value, "");

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const png = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve),
    );
    assert(png);
    pasteAttachments(
      textarea,
      attachmentTransfer([
        new File([png], "screen.png", { type: "image/png" }),
      ]),
    );
    await input.updateComplete;
    const image = root.querySelector("img")!;
    image.loading = "eager";
    await image.decode();
    assertEqual(image.naturalWidth, 1);
    const previewUrl = image.src;
    input.remove();
    assertEqual(
      await fetch(previewUrl).then(
        () => true,
        () => false,
      ),
      false,
    );
  } finally {
    input.remove();
  }
});

// ── Mock ReactiveControllerHost ──────────────────────────────────────────

// Report when all tests are queued
setTimeout(() => {
  if (results.length > 0 && results.every((r) => r.detail !== "pending")) {
    // Already done
  }
}, 5000);
