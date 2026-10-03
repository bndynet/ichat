/**
 * Self-contained strings for `<i-chat-input>`. This package stays dependency-free
 * (only `lit`), so the composer dictionary lives here rather than importing from
 * `@bndynet/ichat-messages`. The shape mirrors `ChatLabels.composer` there, so
 * `<i-chat>` can forward `config.labels.composer` straight through.
 */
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

/** English (default) composer strings. */
export const COMPOSER_LABELS_EN: Required<ComposerLabels> = {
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
};

/** Simplified Chinese composer strings. */
export const COMPOSER_LABELS_ZH_CN: Required<ComposerLabels> = {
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
};

function pickBuiltInComposerLabels(locale: string): Required<ComposerLabels> {
  const loc = locale.toLowerCase();
  if (loc === "zh" || loc.startsWith("zh-")) return COMPOSER_LABELS_ZH_CN;
  return COMPOSER_LABELS_EN;
}

/**
 * Resolve composer strings: built-ins from `locale`, then shallow-merge `labels`
 * overrides. Unknown locales fall back to English.
 */
export function resolveComposerLabels(options: {
  locale?: string;
  labels?: Partial<ComposerLabels>;
}): Required<ComposerLabels> {
  const base = pickBuiltInComposerLabels(options.locale?.trim() || "en");
  if (!options.labels) return base;
  const out = { ...base };
  for (const key of Object.keys(options.labels) as Array<
    keyof ComposerLabels
  >) {
    const value = options.labels[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}
