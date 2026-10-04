<script setup>
import "@bndynet/ichat";
import { nextTick, onMounted, ref } from "vue";
import { textPart } from "@bndynet/ichat";
import { nextId } from "../../composables/demo-data.js";
import ExampleCodeDrawer from "../../components/ExampleCodeDrawer.vue";
import optionsExample from "../../examples/builtin/options.md?raw";

const chatRef = ref(null);
const useCustomInput = ref(false);
const draft = ref("");
const activeTitle = ref("");
const queueLength = ref(0);
const lastDecision = ref("No option form yet");

const chatConfig = {
  locale: "en-US",
};

function addMessage(role, text) {
  const chat = chatRef.value;
  if (!chat) return;
  chat.addMessage({
    id: nextId(),
    role,
    parts: [textPart(text)],
    timestamp: Date.now(),
  });
}

async function waitForChatHost(maxTicks = 30) {
  for (let i = 0; i < maxTicks; i++) {
    if (chatRef.value) return chatRef.value;
    await nextTick();
  }
  return chatRef.value;
}

onMounted(async () => {
  await waitForChatHost();
  addMessage(
    "assistant",
    "Options demo. Use the buttons above the chat to trigger single-select, multi-select, or custom-input forms. Like a confirmation, the option form replaces the input area while active.",
  );
});

function handleSend(e) {
  const content = e.detail.content;
  addMessage("self", content);
  setTimeout(() => {
    addMessage("assistant", `Echo: ${content}`);
  }, 350);
}

function sendDraft() {
  const content = draft.value.trim();
  const chat = chatRef.value;
  if (!content || !chat) return;
  chat.dispatchEvent(
    new CustomEvent("send", {
      detail: { content },
      bubbles: true,
      composed: true,
    }),
  );
  draft.value = "";
}

function handleOptionsChange(e) {
  activeTitle.value = e.detail.active?.title ?? "";
  queueLength.value = e.detail.queueLength;
}

function handleOptionsDecision(e) {
  const result = e.detail;
  const parts = [`${result.request.title}: ${result.action}`];
  if (result.selected.length > 0) {
    parts.push(`selected=[${result.selected.join(", ")}]`);
  }
  if (result.custom) {
    parts.push(`custom="${result.custom}"`);
  }
  lastDecision.value = parts.join(" ");
}

async function requestAndReport(label, request) {
  const chat = chatRef.value;
  if (!chat) return;
  const result = await chat.requestOptions(request);
  const info = {
    action: result.action,
    confirmed: result.confirmed,
    selected: result.selected,
    ...(result.custom ? { custom: result.custom } : {}),
  };
  addMessage(
    "assistant",
    `**${label}** ${result.confirmed ? "confirmed" : "cancelled"}.\n\n\`\`\`json\n${JSON.stringify(info, null, 2)}\n\`\`\``,
  );
}

function requestSingle() {
  void requestAndReport("Choose report", {
    title: "Which report do you want?",
    description: "Choose one option.",
    options: [
      { label: "Quarterly summary", description: "Aggregated Q3 metrics" },
      { label: "Weekly digest", description: "Last 7 days" },
      { label: "Daily report", description: "Today's data" },
    ],
    confirmLabel: "Confirm",
  });
}

function requestMulti() {
  void requestAndReport("Choose channels", {
    title: "Which channels do you need?",
    description: "Select one or more.",
    multiSelect: true,
    options: [
      { label: "Email", value: "email" },
      { label: "Slack", value: "slack" },
      { label: "SMS", value: "sms" },
      { label: "In-app", value: "inbox" },
    ],
    confirmLabel: "Confirm",
  });
}

function requestCustomOnly() {
  void requestAndReport("Name workspace", {
    title: "Name the new workspace",
    description: "No preset options — just type.",
    allowCustomInput: true,
    customInputPlaceholder: "Type a workspace name…",
    confirmLabel: "Create",
  });
}

function requestSingleWithCustom() {
  void requestAndReport("Choose or type", {
    title: "Choose an export format",
    description: "Pick one, or type a custom format.",
    options: [
      { label: "PDF", value: "pdf" },
      { label: "CSV", value: "csv" },
      { label: "XLSX", value: "xlsx" },
    ],
    allowCustomInput: true,
    customInputPlaceholder: "Or type another format…",
    confirmLabel: "Export",
  });
}

function requestMultiWithCustom() {
  void requestAndReport("Multi + custom", {
    title: "Select tags (multi-select)",
    description: "Pick several, or type a custom tag.",
    multiSelect: true,
    allowCustomInput: true,
    options: [
      { label: "Work", value: "work" },
      { label: "Personal", value: "personal" },
      { label: "Urgent", value: "urgent" },
    ],
    customInputPlaceholder: "Type a custom tag…",
    confirmLabel: "Confirm",
  });
}

function queueMixed() {
  void requestAndReport("First (single)", {
    title: "Step 1: choose an environment",
    options: [
      { label: "Development", value: "dev" },
      { label: "Staging", value: "staging" },
      { label: "Production", value: "prod" },
    ],
  });
  void requestAndReport("Second (multi + custom)", {
    title: "Step 2: choose deploy targets",
    multiSelect: true,
    allowCustomInput: true,
    options: [
      { label: "us-east-1", value: "us-east-1" },
      { label: "eu-west-1", value: "eu-west-1" },
    ],
  });
}
</script>

<template>
  <div class="options-demo-bar">
    <div class="options-demo-actions">
      <el-switch
        v-model="useCustomInput"
        size="small"
        active-text="Custom"
        inactive-text="Default"
      />
      <el-button size="small" type="primary" @click="requestSingle">
        Single
      </el-button>
      <el-button size="small" @click="requestMulti"> Multi </el-button>
      <el-button size="small" @click="requestCustomOnly">
        Custom only
      </el-button>
      <el-button size="small" @click="requestSingleWithCustom">
        Single + custom
      </el-button>
      <el-button size="small" @click="requestMultiWithCustom">
        Multi + custom
      </el-button>
      <el-button size="small" text @click="queueMixed"> Mixed queue </el-button>
    </div>
    <div class="options-demo-status">
      <span>Active: {{ activeTitle || "none" }}</span>
      <span>Queue: {{ queueLength }}</span>
      <span
        >Input: {{ useCustomInput ? "custom slot" : "default composer" }}</span
      >
      <span>{{ lastDecision }}</span>
    </div>
  </div>

  <i-chat
    ref="chatRef"
    :config="chatConfig"
    @send="handleSend"
    @options-change="handleOptionsChange"
    @options-decision="handleOptionsDecision"
  >
    <div v-if="useCustomInput" slot="input" class="options-composer">
      <div class="options-composer__label">Custom composer</div>
      <textarea
        v-model="draft"
        class="options-composer__textarea"
        rows="1"
        placeholder="This input is replaced while an option form is active."
        @keydown.enter.exact.prevent="sendDraft"
      />
      <div class="options-composer__toolbar">
        <el-button
          size="small"
          text
          bg
          @click="draft += (draft ? ' ' : '') + '[file]'"
        >
          Attach
        </el-button>
        <el-button
          size="small"
          type="primary"
          :disabled="!draft.trim()"
          @click="sendDraft"
        >
          Send
        </el-button>
      </div>
    </div>
  </i-chat>
  <ExampleCodeDrawer title="Options code example" :content="optionsExample" />
</template>

<style scoped>
.options-demo-bar {
  display: grid;
  gap: 8px;
  padding: 8px 12px;
  margin: 0 0 8px 0;
  border-radius: 8px;
  border: 1px dashed var(--el-border-color, #dcdfe6);
  background: var(--el-fill-color-light, #f5f7fa);
}

.options-demo-actions,
.options-demo-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.options-demo-status {
  color: var(--el-text-color-secondary, #606266);
  font-size: 12px;
}

.options-composer {
  margin: 0 -1rem -1rem -1rem;
  padding: 12px 16px 16px;
  border-top: 1px solid var(--chat-border, #e5e7eb);
  background: var(--el-fill-color-light, #f5f7fa);
}

.options-composer__label {
  margin-bottom: 8px;
  color: var(--el-text-color-secondary, #606266);
  font-size: 12px;
  font-weight: 700;
}

.options-composer__textarea {
  box-sizing: border-box;
  display: block;
  width: 100%;
  min-height: 44px;
  max-height: 150px;
  padding: 10px 12px;
  resize: vertical;
  border: 1px solid var(--chat-border, #e5e7eb);
  border-radius: var(--chat-radius, 8px);
  background: var(--chat-input-bg, var(--chat-surface, #fff));
  color: var(--chat-text, #1a1a2e);
  font: inherit;
  font-size: 14px;
  line-height: 1.45;
}

.options-composer__textarea:focus {
  outline: none;
  border-color: var(--chat-primary, #2563eb);
  box-shadow: 0 0 0 2px
    color-mix(in srgb, var(--chat-primary, #2563eb) 20%, transparent);
}

.options-composer__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
}
</style>
