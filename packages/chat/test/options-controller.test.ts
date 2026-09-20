/**
 * Tests for the built-in option form controller over the shared composer queue.
 */

import assert from "node:assert/strict";
import test from "node:test";
import type { ReactiveController, ReactiveControllerHost } from "lit";
import { Chat } from "../src/components/chat.js";
import type {
  ChatOptionsChangeDetail,
  ChatOptionsResult,
} from "../src/components/chat.js";
import { ComposerInteractionController } from "../src/controllers/composer-interaction-controller.js";
import { OptionsController } from "../src/controllers/options-controller.js";

class MockHost extends EventTarget implements ReactiveControllerHost {
  readonly controllers = new Set<ReactiveController>();
  readonly updateComplete = Promise.resolve(true);
  updateRequests = 0;

  addController(controller: ReactiveController): void {
    this.controllers.add(controller);
  }

  removeController(controller: ReactiveController): void {
    this.controllers.delete(controller);
  }

  requestUpdate(): void {
    this.updateRequests += 1;
  }

  disconnect(): void {
    for (const controller of this.controllers) {
      controller.hostDisconnected?.();
    }
  }
}

function createController(): {
  host: MockHost;
  composer: ComposerInteractionController;
  controller: OptionsController;
} {
  const host = new MockHost();
  const composer = new ComposerInteractionController(host);
  return {
    host,
    composer,
    controller: new OptionsController(host, composer),
  };
}

function createChat(): Chat {
  return new Chat();
}

test("request generates IDs, replaces blank IDs, and keeps public id", async () => {
  const { controller } = createController();

  const generatedPromise = controller.request({
    title: "Generated",
    options: [{ label: "A" }],
  });
  const generated = controller.activeRequest;
  assert.ok(generated);
  assert.match(generated.id, /^options-[0-9a-z]+-[0-9a-z]+$/);
  assert.equal(generated.multiSelect, undefined);
  controller.settle("cancel");
  await generatedPromise;

  const blankPromise = controller.request({
    id: " \t ",
    title: "Blank",
    options: [{ label: "A" }],
  });
  const blank = controller.activeRequest;
  assert.ok(blank);
  assert.match(blank.id, /^options-[0-9a-z]+-[0-9a-z]+$/);
  assert.notEqual(blank.id, generated.id);
  controller.settle("cancel");
  await blankPromise;
});

test("delegates option form requests to the shared composer queue", async () => {
  const { composer, controller } = createController();
  const resultPromise = controller.request({
    id: "delegated",
    title: "Delegated options",
    options: [{ label: "A" }, { label: "B" }],
  });

  assert.equal(composer.active?.id, "delegated");
  assert.equal(composer.active?.kind, "options");
  assert.deepEqual(composer.active?.payload, controller.activeRequest);

  controller.settle("confirm", { selected: ["A"] });
  const result = await resultPromise;
  assert.equal(result.confirmed, true);
  assert.deepEqual(result.selected, ["A"]);
  assert.equal(result.custom, undefined);
  assert.equal(composer.active, null);
});

test("confirm carries selected options and optional custom text", async () => {
  const { controller } = createController();
  const single = controller.request({
    id: "single",
    title: "Pick one",
    options: [{ label: "A" }, { label: "B" }],
  });
  controller.settle("confirm", { selected: ["B"] });
  assert.deepEqual((await single).selected, ["B"]);

  const custom = controller.request({
    id: "custom",
    title: "Custom",
    allowCustomInput: true,
  });
  controller.settle("confirm", { selected: [], custom: "my answer" });
  const customResult = await custom;
  assert.deepEqual(customResult.selected, []);
  assert.equal(customResult.custom, "my answer");
});

test("preserves duplicate public option IDs with unique queue IDs", async () => {
  const { composer, controller } = createController();
  const firstPromise = controller.request({
    id: "duplicate",
    title: "First duplicate",
    options: [{ label: "A" }],
  });
  const secondPromise = controller.request({
    id: "duplicate",
    title: "Second duplicate",
    options: [{ label: "A" }],
  });

  assert.equal(composer.active?.id, "duplicate");
  assert.equal(composer.queue.length, 1);
  assert.notEqual(composer.queue[0].id, "duplicate");
  assert.equal(controller.activeRequest?.id, "duplicate");

  controller.settle("confirm", { selected: ["A"] });
  const first = await firstPromise;
  assert.equal(first.id, "duplicate");

  controller.settle("cancel");
  const second = await secondPromise;
  assert.equal(second.id, "duplicate");
  assert.equal(composer.active, null);
});

test("cancelAll leaves custom interactions and confirmations untouched", async () => {
  const { composer, controller } = createController();
  const customPromise = composer.request({ id: "custom", kind: "x-form" });
  const optionsPromise = controller.request({
    id: "options",
    title: "Queued options",
    options: [{ label: "A" }],
  });
  const confirmationPromise = composer.request({
    id: "confirmation",
    kind: "confirmation",
    payload: { id: "confirmation", title: "Confirm" },
  });

  assert.equal(composer.active?.id, "custom");
  assert.equal(controller.activeRequest, null);
  assert.equal(controller.queueLength, 1);

  controller.cancelAll();
  const options = await optionsPromise;
  assert.equal(options.action, "cancel");
  assert.equal(composer.active?.id, "custom");
  assert.equal(composer.queueLength, 1);

  composer.completeActive("custom", "done");
  assert.equal((await customPromise).status, "completed");
  assert.equal(composer.active?.id, "confirmation");
});

test("settle emits options-decision before options-change", async () => {
  const { host, controller } = createController();
  const eventOrder: string[] = [];
  let decision: ChatOptionsResult | undefined;

  host.addEventListener("options-decision", (event) => {
    eventOrder.push(event.type);
    decision = (event as CustomEvent<ChatOptionsResult>).detail;
  });
  host.addEventListener("options-change", (event) => {
    eventOrder.push(event.type);
  });

  const resultPromise = controller.request({
    id: "ordered",
    title: "Ordered",
    options: [{ label: "A" }],
  });
  eventOrder.length = 0;

  controller.settle("confirm", { selected: ["A"] });
  const result = await resultPromise;

  assert.deepEqual(eventOrder, ["options-decision", "options-change"]);
  assert.deepEqual(decision, result);
});

test("clearOptions cancels active and queued promises without decisions", async () => {
  const chat = createChat();
  const decisions: ChatOptionsResult[] = [];
  const changes: ChatOptionsChangeDetail[] = [];

  chat.addEventListener("options-decision", (event) => {
    decisions.push((event as CustomEvent<ChatOptionsResult>).detail);
  });
  chat.addEventListener("options-change", (event) => {
    changes.push((event as CustomEvent<ChatOptionsChangeDetail>).detail);
  });

  const promises = [
    chat.requestOptions({
      id: "clear-1",
      title: "One",
      options: [{ label: "A" }],
    }),
    chat.requestOptions({
      id: "clear-2",
      title: "Two",
      options: [{ label: "A" }],
    }),
  ];
  changes.length = 0;

  chat.clearOptions();
  const results = await Promise.all(promises);

  assert.deepEqual(
    results.map(({ id, action, confirmed }) => ({ id, action, confirmed })),
    [
      { id: "clear-1", action: "cancel", confirmed: false },
      { id: "clear-2", action: "cancel", confirmed: false },
    ],
  );
  assert.equal(decisions.length, 0);
  assert.equal(changes.length, 1);
});
