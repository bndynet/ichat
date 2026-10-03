import type { DateSeparatorLabels } from "./types.js";
import {
  DATE_SEPARATOR_LABELS_EN,
  DATE_SEPARATOR_LABELS_ZH_CN,
} from "./date-separator.js";

/** Strings for the default composer (`<i-chat-input>`). */
export interface ComposerLabels {
  /** Textarea placeholder. */
  placeholder: string;
  /** Overlay shown while speech recognition is active. */
  voiceListening: string;
  /** Send button `aria-label`. */
  send: string;
  /** Send button `title` tooltip. */
  sendTitle: string;
  /** Cancel (stop streaming) button `aria-label`. */
  cancel: string;
  /** Cancel button `title` tooltip. */
  cancelTitle: string;
  /** Voice button `aria-label` when idle. */
  voiceStart: string;
  /** Voice button `title` when idle. */
  voiceStartTitle: string;
  /** Voice button `aria-label` while listening. */
  voiceStop: string;
  /** Voice button `title` while listening. */
  voiceStopTitle: string;
  attachFiles?: string;
  pendingAttachments?: string;
  /** Use `{name}` for the filename. */
  removeAttachment?: string;
  unnamedAttachment?: string;
  /** Use `{name}` for the filename. */
  attachmentTypeError?: string;
  /** Use `{name}` and `{limit}` for the filename and formatted size limit. */
  attachmentSizeError?: string;
  /** Use `{name}` and `{limit}` for the filename and maximum file count. */
  attachmentCountError?: string;
  attachmentSendError?: string;
}

/** Strings for the collapsible reasoning / "thinking" block. */
export interface ReasoningLabels {
  /** Header while the model is still thinking/streaming. */
  thinking: string;
  /** Header once reasoning has completed. */
  reasoning: string;
}

/** Strings for the tool-call card (`<i-chat-tool-call>`). */
export interface ToolCallLabels {
  /** State: `input-streaming`. */
  preparing: string;
  /** State: `input-available`. */
  ready: string;
  /** State: `executing`. */
  running: string;
  /** State: `output-available`. */
  success: string;
  /** State: `output-error`. */
  error: string;
  /** Section heading above the arguments block. */
  argumentsSection: string;
  /** Section heading above the error block. */
  errorSection: string;
  /** Section heading above the result block. */
  resultSection: string;
  /** Human-in-the-loop approve button. */
  approve: string;
  /** Human-in-the-loop reject button. */
  reject: string;
  /** Shown after the user approves. */
  approved: string;
  /** Shown after the user rejects. */
  rejected: string;
}

/** Strings for the collapsible todo panel (`<i-chat-todo>`). */
export interface TodoLabels {
  /** Default panel title when the part does not provide one. */
  title: string;
  /** Compact completed/total progress shown in the header. */
  progress: (completed: number, total: number) => string;
  expand: string;
  collapse: string;
  changeStatus: string;
  pending: string;
  active: string;
  done: string;
  error: string;
  skipped: string;
}

/** Strings for the message list shell (`<i-chat-messages>`). */
export interface MessagesLabels {
  /** Placeholder shown when there are no messages. */
  empty: string;
  /** `aria-label` for the error-banner dismiss button. */
  dismissError: string;
  /** `aria-label` for the scroll-to-latest button. */
  scrollToLatest: string;
  /** `aria-label` for the chat messages region. */
  chatMessages: string;
  /** `aria-label` for the pending (generating) indicator. */
  generating: string;
}

/** Strings for composer-level confirmations (`<i-chat>`). */
export interface ConfirmationLabels {
  /** Default confirm button text. */
  confirm: string;
  /** Default cancel button text. */
  cancel: string;
  /** Summary label for structured details. */
  details: string;
}

/** Strings for composer-level option forms (`<i-chat-options>`). */
export interface OptionsLabels {
  /** Default confirm/submit button text. */
  confirm: string;
  /** Default cancel button text. */
  cancel: string;
  /** Placeholder for the optional free-text "custom answer" input. */
  customInput: string;
  /** Hint shown when a required option form has no selection and no custom text. */
  requiredHint: string;
}

/**
 * Complete set of user-facing UI strings for the chat components. Built-ins are
 * provided for `en` (default) and `zh` / `zh-CN`. Hosts override any subset via
 * {@link ChatConfig.labels}; values are deep-merged on top of the locale base,
 * so you only specify the strings you want to change.
 */
export interface ChatLabels {
  composer: ComposerLabels;
  reasoning: ReasoningLabels;
  toolCall: ToolCallLabels;
  todo: TodoLabels;
  messages: MessagesLabels;
  confirmation: ConfirmationLabels;
  options: OptionsLabels;
  dateSeparator: DateSeparatorLabels;
}

/** Recursive partial used for label overrides (functions are kept atomic). */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (...args: never[]) => unknown
    ? T[K]
    : DeepPartial<T[K]>;
};

/** English (default) UI strings. */
export const CHAT_LABELS_EN: ChatLabels = {
  composer: {
    placeholder: "Type a message…",
    voiceListening: "Listening…",
    send: "Send",
    sendTitle: "Send message",
    cancel: "Cancel",
    cancelTitle: "Stop generating",
    voiceStart: "Voice input",
    voiceStartTitle: "Voice input",
    voiceStop: "Stop voice input",
    voiceStopTitle: "Stop dictation",
    attachFiles: "Add files",
    pendingAttachments: "Pending attachments",
    removeAttachment: "Remove {name}",
    unnamedAttachment: "Unnamed attachment",
    attachmentTypeError: "{name} is not an allowed file type.",
    attachmentSizeError: "{name} exceeds the {limit} file size limit.",
    attachmentCountError:
      "Could not add {name}. The attachment limit is {limit}.",
    attachmentSendError: "Could not send the attachments. Try again.",
  },
  reasoning: {
    thinking: "Thinking...",
    reasoning: "Thought summary",
  },
  toolCall: {
    preparing: "Preparing…",
    ready: "Ready",
    running: "Running…",
    success: "Success",
    error: "Error",
    argumentsSection: "Arguments",
    errorSection: "Error",
    resultSection: "Result",
    approve: "Approve",
    reject: "Reject",
    approved: "Approved",
    rejected: "Rejected",
  },
  todo: {
    title: "To-dos",
    progress: (completed, total) => `${completed}/${total} completed`,
    expand: "Expand to-dos",
    collapse: "Collapse to-dos",
    changeStatus: "Change status",
    pending: "Pending",
    active: "In progress",
    done: "Completed",
    error: "Failed",
    skipped: "Skipped",
  },
  messages: {
    empty: "No messages yet. Start a conversation!",
    dismissError: "Dismiss error",
    scrollToLatest: "Scroll to latest message",
    chatMessages: "Chat messages",
    generating: "Generating response…",
  },
  confirmation: {
    confirm: "Confirm",
    cancel: "Cancel",
    details: "Details",
  },
  options: {
    confirm: "Confirm",
    cancel: "Cancel",
    customInput: "Type your own answer…",
    requiredHint: "Select an option or type an answer.",
  },
  dateSeparator: DATE_SEPARATOR_LABELS_EN,
};

/** Simplified Chinese UI strings. */
export const CHAT_LABELS_ZH_CN: ChatLabels = {
  composer: {
    placeholder: "输入消息…",
    voiceListening: "正在聆听…",
    send: "发送",
    sendTitle: "发送消息",
    cancel: "取消",
    cancelTitle: "停止生成",
    voiceStart: "语音输入",
    voiceStartTitle: "语音输入",
    voiceStop: "停止语音输入",
    voiceStopTitle: "停止听写",
    attachFiles: "添加文件",
    pendingAttachments: "待发送附件",
    removeAttachment: "移除 {name}",
    unnamedAttachment: "未命名附件",
    attachmentTypeError: "不支持 {name} 的文件类型。",
    attachmentSizeError: "{name} 超出单文件大小限制（{limit}）。",
    attachmentCountError: "无法添加 {name}，附件数量上限为 {limit}。",
    attachmentSendError: "附件发送失败，请重试。",
  },
  reasoning: {
    thinking: "正在分析...",
    reasoning: "思考摘要",
  },
  toolCall: {
    preparing: "准备中…",
    ready: "就绪",
    running: "运行中…",
    success: "成功",
    error: "错误",
    argumentsSection: "参数",
    errorSection: "错误",
    resultSection: "结果",
    approve: "允许",
    reject: "拒绝",
    approved: "已允许",
    rejected: "已拒绝",
  },
  todo: {
    title: "待办事项",
    progress: (completed, total) => `已完成 ${completed}/${total}`,
    expand: "展开待办事项",
    collapse: "收起待办事项",
    changeStatus: "更改状态",
    pending: "未开始",
    active: "进行中",
    done: "已完成",
    error: "失败",
    skipped: "已跳过",
  },
  messages: {
    empty: "还没有消息，开始对话吧！",
    dismissError: "关闭错误提示",
    scrollToLatest: "滚动到最新消息",
    chatMessages: "聊天消息",
    generating: "正在生成回复…",
  },
  confirmation: {
    confirm: "确认",
    cancel: "取消",
    details: "详情",
  },
  options: {
    confirm: "确认",
    cancel: "取消",
    customInput: "输入你的答案…",
    requiredHint: "请选择一个选项或输入答案。",
  },
  dateSeparator: DATE_SEPARATOR_LABELS_ZH_CN,
};

/** Pick the built-in dictionary for a BCP 47 tag (falls back to English). */
function pickBuiltInLabels(locale: string): ChatLabels {
  const loc = locale.toLowerCase();
  if (loc === "zh" || loc.startsWith("zh-")) return CHAT_LABELS_ZH_CN;
  return CHAT_LABELS_EN;
}

/** Merge a partial label section on top of a complete base section. */
function mergeSection<T>(base: T, override?: DeepPartial<T>): T {
  if (!override) return base;
  const out = { ...base };
  const src = override as Record<string, unknown>;
  for (const key of Object.keys(src)) {
    const value = src[key];
    if (value !== undefined) {
      (out as Record<string, unknown>)[key] = value;
    }
  }
  return out;
}

/**
 * Resolve the final {@link ChatLabels}: pick the built-in dictionary for
 * `locale`, then deep-merge `labels` (one level of sections) on top. Unknown
 * locales fall back to English.
 */
export function resolveLabels(options: {
  locale?: string;
  labels?: DeepPartial<ChatLabels>;
}): ChatLabels {
  const base = pickBuiltInLabels(options.locale?.trim() || "en");
  const o = options.labels;
  const dateSeparatorOverride: DeepPartial<DateSeparatorLabels> | undefined =
    o?.dateSeparator ? { ...(o.dateSeparator ?? {}) } : undefined;

  return {
    composer: mergeSection(base.composer, o?.composer),
    reasoning: mergeSection(base.reasoning, o?.reasoning),
    toolCall: mergeSection(base.toolCall, o?.toolCall),
    todo: mergeSection(base.todo, o?.todo),
    messages: mergeSection(base.messages, o?.messages),
    confirmation: mergeSection(base.confirmation, o?.confirmation),
    options: mergeSection(base.options, o?.options),
    dateSeparator: mergeSection(base.dateSeparator, dateSeparatorOverride),
  };
}
