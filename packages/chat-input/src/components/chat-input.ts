import { LitElement, html, nothing, unsafeCSS, type PropertyValues } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { repeat } from "lit/directives/repeat.js";
import {
  getClipboardFiles,
  validateAttachments,
  type AttachmentRejection,
  type ChatAttachmentOptions,
  type ChatSendDetail,
} from "../attachments.js";
import { setVersionAttribute } from "../version.js";
import { resolveComposerLabels, type ComposerLabels } from "../i18n.js";
import { chatInputIcons } from "../icons.js";
import styles from "../styles/chat-input.scss";

type SpeechRecognitionCtor = new () => SpeechRecognition;

interface PendingAttachment {
  file: File;
  previewUrl?: string;
}

function formatAttachmentLabel(
  template: string,
  name: string,
  limit = "",
): string {
  return template.replace(/\{(name|limit)\}/g, (_, field) =>
    field === "name" ? name : limit,
  );
}

/** Errors after which dictation cannot continue until the user retries (Chrome `network` = no reach to speech backend). */
const VOICE_FATAL_ERROR_CODES = new Set([
  "not-allowed",
  "service-not-allowed",
  "audio-capture",
  "network",
]);

/** Minimal typing for the Web Speech API (Chromium / Safari). */
interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((this: SpeechRecognition, ev: Event) => void) | null;
  onresult:
    ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
  onerror:
    ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null;
  onend: ((this: SpeechRecognition, ev: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

/**
 * `<i-chat-input>` — A chat composer Web Component.
 *
 * Features:
 * - Stacked layout: text field on top, toolbar row below (send on the bottom-right)
 * - Auto-resizing textarea
 * - Enter to send, Shift+Enter for newline
 * - Voice input (Web Speech API) to the left of send when not streaming, if
 *   `showVoiceInput` is true and the browser supports speech recognition in a
 *   secure context (while listening, the textarea is read-only for the user
 *   and a clear overlay shows status)
 * - Send / Cancel buttons depending on streaming state
 * - Optional local attachment picker, paste, and previews
 * - Busy state locks the composer while the host preprocesses or streams a request
 * - Fires `send` and `cancel` custom events
 *
 * Slot `actions` — bottom-left toolbar (attach / model / tools, etc.).
 *
 * @fires send - `ChatSendDetail` when the user submits a message
 * @fires cancel - Fired when the user clicks the cancel button during streaming
 * @fires voice-input - `{ detail: { kind, … } }` — diagnostics for speech recognition (see `voiceDiagnostics`)
 */
@customElement("i-chat-input")
export class ChatInput extends LitElement {
  static styles = unsafeCSS(styles);

  /**
   * Textarea placeholder. When empty (default), the localized placeholder from
   * `locale` / `labels` is used; set it to override that for this composer.
   */
  @property() placeholder = "";

  /**
   * BCP 47 locale for built-in composer strings. Built-ins: `en` (default),
   * `zh` / `zh-CN`. Unknown locales fall back to English.
   */
  @property() locale = "";

  /**
   * Partial overrides merged on top of the strings chosen via `locale`. Provide
   * only the keys you want to change.
   */
  @property({ attribute: false }) labels?: Partial<ComposerLabels>;

  /** When true the cancel button is shown instead of the send button. */
  @property({ type: Boolean, reflect: true }) streaming = false;

  /** Block submission and voice input while still allowing the next draft to be edited. */
  @property({ type: Boolean, reflect: true }) busy = false;

  /** Disable the input (greyed-out, non-interactive). */
  @property({ type: Boolean, reflect: true }) disabled = false;

  private _conversationId = "";

  /** Identify the conversation that owns the current draft. */
  @property({ attribute: "conversation-id" })
  get conversationId(): string {
    return this._conversationId;
  }

  set conversationId(value: string) {
    const id = value ?? "";
    if (id === this._conversationId) return;
    this._conversationId = id;
    this.resetDraft();
  }

  /** Enable the built-in local attachment picker and paste handling. */
  @property({ type: Boolean, attribute: "enable-attachments" })
  enableAttachments = false;

  /** File selection restrictions. Omitted options impose no limit. */
  @property({ attribute: false }) attachmentOptions?: ChatAttachmentOptions;

  /** @internal Used by the chat shell to commit the draft after middleware. */
  submitWithAttachments?: (
    detail: ChatSendDetail,
    commit: () => boolean,
  ) => Promise<void>;

  /** BCP 47 language tag for speech recognition (e.g. `zh-CN`, `en-US`). Defaults to `navigator.language`. */
  @property({ attribute: "voice-lang" }) voiceLang = "";

  /**
   * Shown on the listening overlay while speech recognition is active. When
   * empty (default), the localized string from `locale` / `labels` is used.
   */
  @property({ attribute: "voice-listening-label" }) voiceListeningLabel = "";

  /**
   * When true (default), the voice button is shown **only if** the browser supports
   * the Web Speech API. When false, the button is never shown.
   */
  @property({ type: Boolean, reflect: true, attribute: "show-voice-input" })
  showVoiceInput = true;

  /**
   * When true, logs speech-recognition milestones to the console (`console.debug`).
   * `voice-input` events are always dispatched for important kinds regardless of this flag.
   */
  @property({ type: Boolean, reflect: true, attribute: "voice-diagnostics" })
  voiceDiagnostics = false;

  @state() private _value = "";
  @state() private _listening = false;
  @state() private _attachments: PendingAttachment[] = [];
  @state() private _attachmentRejections: AttachmentRejection[] = [];
  @state() private _attachmentSendFailed = false;
  @state() private _attachmentSubmission?: PendingAttachment[];
  @state() private _filePickerRevision = 0;
  @query(".chat-input-textarea") private _textarea!: HTMLTextAreaElement;
  @query(".chat-input-file-picker") private _filePicker?: HTMLInputElement;
  @query(".chat-input-attach") private _attachButton?: HTMLButtonElement;

  private _draftRevision = 0;
  private _recognition: SpeechRecognition | null = null;
  /** Text before the current browser recognition segment; refreshed on each `onend` when dictation stays on. */
  private _voiceSnapshot = "";

  /**
   * Effective composer strings: built-ins from `locale`, host `labels`
   * overrides, then the explicit `placeholder` / `voiceListeningLabel`
   * attributes (kept for backward compatibility) win when non-empty.
   */
  private get _labels(): Required<ComposerLabels> {
    const resolved = resolveComposerLabels({
      locale: this.locale,
      labels: this.labels,
    });
    return {
      ...resolved,
      placeholder: this.placeholder || resolved.placeholder,
      voiceListening: this.voiceListeningLabel || resolved.voiceListening,
    };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    setVersionAttribute(this);
  }

  override firstUpdated(): void {
    this._autoResize();
  }

  override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has("enableAttachments") && !this.enableAttachments) {
      this._clearAttachments();
    }
    if (
      this._listening &&
      (this.disabled || this.busy || this.streaming) &&
      (changed.has("disabled") ||
        changed.has("busy") ||
        changed.has("streaming"))
    ) {
      this._stopVoiceRecognition(true);
    }
  }

  override disconnectedCallback(): void {
    this._stopVoiceRecognition(true);
    this.resetAttachments();
    super.disconnectedCallback();
  }

  private static _speechRecognitionCtor(): SpeechRecognitionCtor | null {
    if (typeof window === "undefined") return null;
    const w = window as Window & {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
  }

  /**
   * Whether the host browser can actually use speech recognition (no button
   * is rendered when false). The Web Speech API requires a secure context:
   * on plain-HTTP origins the constructor may exist, but `start()` fails with
   * `not-allowed`, so an insecure origin counts as unsupported.
   */
  static isVoiceInputSupported(): boolean {
    if (typeof window === "undefined") return false;
    if (window.isSecureContext === false) return false;
    return ChatInput._speechRecognitionCtor() !== null;
  }

  private _voiceEmit(kind: string, detail: Record<string, unknown> = {}): void {
    const payload = { kind, ...detail };
    if (this.voiceDiagnostics) {
      console.debug("[i-chat-input] voice-input", payload);
    }
    this.dispatchEvent(
      new CustomEvent("voice-input", {
        detail: payload,
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Drop any previous engine instance so the next `start()` always uses a fresh `SpeechRecognition`. */
  private _disposeRecognitionInstance(): void {
    const dead = this._recognition;
    if (!dead) return;
    dead.onstart = null;
    dead.onresult = null;
    dead.onerror = null;
    dead.onend = null;
    try {
      dead.abort();
    } catch {
      /* already stopped */
    }
    this._recognition = null;
  }

  private _getOrCreateRecognition(): SpeechRecognition | null {
    if (this._recognition) return this._recognition;
    const Ctor = ChatInput._speechRecognitionCtor();
    if (!Ctor) return null;
    const r = new Ctor();
    r.continuous = true;
    r.interimResults = true;
    r.lang = this.voiceLang.trim() || navigator.language || "en-US";

    r.onstart = () => {
      if (this._recognition !== r) return;
      this._voiceEmit("recognition-started", { lang: r.lang });
    };

    r.onresult = (ev: SpeechRecognitionEvent) => {
      if (this._recognition !== r || !this._listening) return;
      let line = "";
      for (let i = 0; i < ev.results.length; i++) {
        line += ev.results[i][0]?.transcript ?? "";
      }
      const merged = this._voiceSnapshot + line;
      this.setValue(merged);
      this.requestUpdate();
      if (this.voiceDiagnostics) {
        this._voiceEmit("result", {
          transcriptLength: merged.length,
          transcriptPreview: merged.slice(-120),
          resultIndex: ev.resultIndex,
          resultsLength: ev.results.length,
        });
      }
    };

    r.onerror = (ev: SpeechRecognitionErrorEvent) => {
      console.error("[i-chat-input] voice-error", ev);
      if (this._recognition !== r) return;
      const code = ev.error;
      const hint =
        code === "network"
          ? "Speech recognition needs network access (Chrome uses a cloud service). Check Wi‑Fi/VPN, firewall, or corporate proxy blocking Google."
          : undefined;
      this._voiceEmit("error", hint ? { code, hint } : { code });
      if (code === "aborted") return;
      if (VOICE_FATAL_ERROR_CODES.has(code)) {
        this._listening = false;
        this._recognition = null;
        this._voiceEmit("session-ended", { reason: code });
      }
    };

    r.onend = () => {
      if (this._recognition !== r) return;
      if (!this._listening) {
        this._recognition = null;
        return;
      }
      if (this.voiceDiagnostics) {
        this._voiceEmit("recognition-segment-ended", { willRestart: true });
      }
      this._voiceSnapshot = this._value;
      this._scheduleVoiceRecognitionRestart();
    };

    this._recognition = r;
    return r;
  }

  /** Browsers often fire `onend` after silence or per phrase; restart while the user keeps dictation on. */
  private _scheduleVoiceRecognitionRestart(): void {
    const r = this._recognition;
    if (!r || !this._listening) return;
    queueMicrotask(() => {
      if (!this._listening || this._recognition !== r) return;
      try {
        r.start();
      } catch (e) {
        this._listening = false;
        this._recognition = null;
        this._voiceEmit("restart-failed", { error: String(e) });
      }
    });
  }

  private _toggleVoice(): void {
    if (this._composerLocked) return;
    if (this._listening) {
      this._stopVoiceRecognition(false);
      return;
    }
    this._disposeRecognitionInstance();
    const r = this._getOrCreateRecognition();
    if (!r) return;
    r.lang = this.voiceLang.trim() || navigator.language || "en-US";
    this._voiceSnapshot = this._value;
    try {
      r.start();
      this._listening = true;
      this._voiceEmit("session-started", { lang: r.lang });
    } catch (e) {
      this._listening = false;
      this._recognition = null;
      this._voiceEmit("start-failed", { error: String(e) });
    }
  }

  private _stopVoiceRecognition(abort: boolean): void {
    const wasListening = this._listening;
    this._listening = false;
    const r = this._recognition;
    if (!r) return;
    try {
      if (abort) r.abort();
      else r.stop();
    } catch {
      /* already stopped */
    }
    if (abort) this._recognition = null;
    if (wasListening) {
      this._voiceEmit("session-stopped", { aborted: abort });
    }
  }

  /** Programmatically set the textarea value. */
  setValue(value: string): void {
    this._draftRevision++;
    this._value = value;
    if (this._textarea) {
      this._textarea.value = value;
      this._autoResize();
    }
  }

  /** @internal Drops the pending attachment draft when the owning chat clears. */
  resetAttachments(): void {
    this._filePickerRevision++;
    this._attachmentSubmission = undefined;
    this._clearAttachments();
  }

  /** @internal Resets the built-in composer at a conversation boundary. */
  resetDraft(): void {
    this.resetAttachments();
    this.setValue("");
    this._stopVoiceRecognition(true);
  }

  /** Focus the textarea. */
  override focus(): void {
    this._textarea?.focus();
  }

  /**
   * Clicking anywhere inside the box focuses the textarea, except when the
   * click lands on the textarea itself, an interactive control (buttons,
   * links, etc.), or slotted content in the `actions` slot.
   */
  private _handleWrapperClick(e: Event): void {
    if (this.disabled || this._listening) return;
    const path = e.composedPath();
    const origin = path.find((n): n is Element => n instanceof Element);
    if (!origin) return;
    // Slotted `actions` content lives in the light DOM — keep its own focus.
    if (origin.getRootNode() !== this.shadowRoot) return;
    // Interactive controls (including the textarea) handle focus themselves.
    if (
      origin.closest(
        "button, a[href], [role='button'], input, textarea, select, [contenteditable='true']",
      )
    )
      return;
    this._textarea?.focus();
  }

  private _handleInput(e: Event): void {
    this._draftRevision++;
    this._value = (e.target as HTMLTextAreaElement).value;
    this._autoResize();
  }

  private _handleKeydown(e: KeyboardEvent): void {
    if (this._listening) return;
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      this._submit();
    }
  }

  private get _composerLocked(): boolean {
    return (
      this.busy ||
      this.streaming ||
      this.disabled ||
      this._attachmentSubmission !== undefined
    );
  }

  private get _canAddAttachments(): boolean {
    return this.enableAttachments && !this._composerLocked && !this._listening;
  }

  private get _canSend(): boolean {
    return (
      !this._composerLocked &&
      !this._listening &&
      (this._value.trim().length > 0 ||
        (this.enableAttachments && this._attachments.length > 0))
    );
  }

  private _openFilePicker(): void {
    if (this._canAddAttachments) this._filePicker?.click();
  }

  private _handleFilesPicked(event: Event, revision: number): void {
    const picker = event.currentTarget as HTMLInputElement;
    const files = Array.from(picker.files ?? []);
    picker.value = "";
    if (revision !== this._filePickerRevision) return;
    this._addAttachments(files);
  }

  private _handlePaste(event: ClipboardEvent): void {
    if (
      !this._canAddAttachments ||
      event.defaultPrevented ||
      !event.clipboardData
    )
      return;
    const files = getClipboardFiles(event.clipboardData);
    if (files.length === 0) return;
    if (!event.clipboardData.getData("text/plain")) event.preventDefault();
    this._addAttachments(files);
  }

  private _addAttachments(files: File[]): void {
    if (!this._canAddAttachments || files.length === 0) return;
    const { accepted, rejected } = validateAttachments(
      files,
      this.attachmentOptions,
      this._attachments.length,
    );
    this._attachmentRejections = rejected;
    this._attachmentSendFailed = false;
    if (accepted.length === 0) return;
    const attachments = accepted.map((file): PendingAttachment => {
      if (file.type.startsWith("image/")) {
        try {
          return { file, previewUrl: URL.createObjectURL(file) };
        } catch {
          // The filename remains visible when a preview URL is unavailable.
        }
      }
      return { file };
    });
    this._attachments = [...this._attachments, ...attachments];
  }

  private _releasePreview(attachment: PendingAttachment): void {
    if (attachment.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
    delete attachment.previewUrl;
  }

  private _handlePreviewError(attachment: PendingAttachment): void {
    this._releasePreview(attachment);
    this.requestUpdate();
  }

  private _clearAttachments(): void {
    for (const attachment of this._attachments)
      this._releasePreview(attachment);
    if (this._attachments.length > 0) this._attachments = [];
    if (this._attachmentRejections.length > 0) this._attachmentRejections = [];
    if (this._attachmentSendFailed) this._attachmentSendFailed = false;
  }

  private _removeAttachment(attachment: PendingAttachment): void {
    if (!this._canAddAttachments) return;
    const index = this._attachments.indexOf(attachment);
    if (index === -1) return;
    const buttons = this.renderRoot.querySelectorAll<HTMLButtonElement>(
      ".chat-input-attachment-remove",
    );
    if (this.shadowRoot?.activeElement === buttons[index]) {
      (buttons[index + 1] ?? buttons[index - 1] ?? this._attachButton)?.focus();
    }
    this._releasePreview(attachment);
    this._attachments = this._attachments.filter((item) => item !== attachment);
    this._attachmentRejections = [];
    this._attachmentSendFailed = false;
  }

  private _attachmentsPassValidation(files: readonly File[]): boolean {
    this._attachmentRejections = validateAttachments(
      files,
      this.attachmentOptions,
    ).rejected;
    return this._attachmentRejections.length === 0;
  }

  private _submit(): void {
    if (!this._canSend) return;
    const content = this._value.trim();
    const attachments = this._attachments;
    const files = this.enableAttachments
      ? attachments.map(({ file }) => file)
      : [];
    const detail = files.length > 0 ? { content, files } : { content };
    if (files.length > 0) {
      this._attachmentSendFailed = false;
      if (!this._attachmentsPassValidation(files)) return;
      if (this.submitWithAttachments) {
        void this._submitAttachmentDraft(
          this.submitWithAttachments,
          detail,
          attachments,
        );
        return;
      }
    }

    const revision = this._draftRevision;
    this.dispatchEvent(
      new CustomEvent<ChatSendDetail>("send", {
        detail,
        bubbles: true,
        composed: true,
      }),
    );

    if (revision === this._draftRevision) this.setValue("");
    if (this._attachments === attachments) this._clearAttachments();
  }

  private async _submitAttachmentDraft(
    submit: NonNullable<ChatInput["submitWithAttachments"]>,
    detail: ChatSendDetail,
    attachments: PendingAttachment[],
  ): Promise<void> {
    const revision = this._draftRevision;
    const isCurrent = () =>
      this.isConnected &&
      this.enableAttachments &&
      this._attachments === attachments;
    this._attachmentSubmission = attachments;
    try {
      await submit(detail, () => {
        if (
          !isCurrent() ||
          !this._attachmentsPassValidation(detail.files ?? [])
        )
          return false;
        this._clearAttachments();
        if (revision === this._draftRevision) this.setValue("");
        return true;
      });
    } catch {
      if (isCurrent()) this._attachmentSendFailed = true;
    } finally {
      if (this._attachmentSubmission === attachments)
        this._attachmentSubmission = undefined;
    }
  }

  private _cancel(): void {
    this.dispatchEvent(
      new CustomEvent("cancel", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _autoResize(): void {
    const ta = this._textarea;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }

  private _attachmentErrorLabel(
    rejection: AttachmentRejection,
    labels: Required<ComposerLabels>,
  ): string {
    const name = rejection.name || labels.unnamedAttachment;
    if (rejection.kind === "type")
      return formatAttachmentLabel(labels.attachmentTypeError, name);

    let numberFormat: Intl.NumberFormat;
    try {
      numberFormat = new Intl.NumberFormat(this.locale.trim() || "en");
    } catch {
      numberFormat = new Intl.NumberFormat("en");
    }
    if (rejection.kind === "count") {
      return formatAttachmentLabel(
        labels.attachmentCountError,
        name,
        numberFormat.format(rejection.limit),
      );
    }
    return formatAttachmentLabel(
      labels.attachmentSizeError,
      name,
      `${numberFormat.format(rejection.limit)} B`,
    );
  }

  private _renderAttachments(labels: Required<ComposerLabels>) {
    const items = repeat(
      this._attachments,
      (attachment) => attachment,
      (attachment) => this._renderAttachment(attachment, labels),
    );
    const errors = this._attachmentRejections.map(
      (rejection) =>
        html`<li dir="auto">
          ${this._attachmentErrorLabel(rejection, labels)}
        </li>`,
    );
    return html`
      ${
        this._attachments.length > 0
          ? html`<ul
              class="chat-input-attachments"
              aria-label=${labels.pendingAttachments}
              role="list"
            >
              ${items}
            </ul>`
          : nothing
      }
      <div class="chat-input-attachment-status" role="status">
        ${
          errors.length > 0
            ? html`<ul>
                ${errors}
              </ul>`
            : nothing
        }
        ${this._attachmentSendFailed ? html`<p>${labels.attachmentSendError}</p>` : nothing}
      </div>
    `;
  }

  private _renderAttachment(
    attachment: PendingAttachment,
    labels: Required<ComposerLabels>,
  ) {
    const name = attachment.file.name || labels.unnamedAttachment;
    const removeLabel = formatAttachmentLabel(labels.removeAttachment, name);
    return html`
      <li class="chat-input-attachment">
        ${
          attachment.previewUrl
            ? html`<img
                class="chat-input-attachment-preview"
                src=${attachment.previewUrl}
                alt=""
                loading="lazy"
                decoding="async"
                @error=${() => this._handlePreviewError(attachment)}
              />`
            : nothing
        }
        <bdi class="chat-input-attachment-name" title=${name}>${name}</bdi>
        <button
          type="button"
          class="chat-input-attachment-remove"
          aria-label=${removeLabel}
          title=${removeLabel}
          ?disabled=${!this._canAddAttachments}
          @click=${() => this._removeAttachment(attachment)}
        >
          ${chatInputIcons.remove()}
        </button>
      </li>
    `;
  }

  render() {
    const showVoiceButton =
      this.showVoiceInput && ChatInput.isVoiceInputSupported();
    const fieldLocked = this.disabled || this._listening;
    const L = this._labels;
    const filePickerRevision = this._filePickerRevision;

    return html`
      <div
        class="chat-input-wrapper ${fieldLocked ? "chat-input-wrapper--locked" : ""}"
        @click=${this._handleWrapperClick}
      >
        ${this.enableAttachments ? this._renderAttachments(L) : nothing}
        <div
          class="chat-input-field ${this._listening ? "chat-input-field--listening" : ""}"
        >
          <textarea
            class="chat-input-textarea"
            rows="1"
            placeholder=${this._listening ? "" : L.placeholder}
            ?disabled=${fieldLocked}
            .value=${this._value}
            @input=${this._handleInput}
            @keydown=${this._handleKeydown}
            @paste=${this._handlePaste}
          ></textarea>
          ${
            this._listening
              ? html`
                  <div
                    class="chat-input-listening-overlay"
                    role="status"
                    aria-live="polite"
                  >
                    <span class="chat-input-listening-overlay__label"
                      >${L.voiceListening}</span
                    >
                  </div>
                `
              : nothing
          }
        </div>
        <div class="chat-input-toolbar">
          <div
            class="chat-input-toolbar-start"
            ?inert=${this._composerLocked}
            aria-disabled=${this._composerLocked ? "true" : "false"}
          >
            ${
              this.enableAttachments
                ? html`
                    ${keyed(
                      filePickerRevision,
                      html`<input
                        type="file"
                        class="chat-input-file-picker"
                        hidden
                        multiple
                        accept=${this.attachmentOptions?.accept ?? ""}
                        ?disabled=${!this._canAddAttachments}
                        @change=${(event: Event) => this._handleFilesPicked(event, filePickerRevision)}
                      />`,
                    )}
                    <button
                      type="button"
                      class="chat-input-btn chat-input-attach"
                      aria-label=${L.attachFiles}
                      title=${L.attachFiles}
                      ?disabled=${!this._canAddAttachments}
                      @click=${this._openFilePicker}
                    >
                      ${chatInputIcons.attach()}
                    </button>
                  `
                : nothing
            }
            <slot name="actions"></slot>
          </div>
          <div class="chat-input-toolbar-end">
            ${
              this.streaming
                ? html`
                    <button
                      class="chat-input-btn chat-input-cancel"
                      @click=${this._cancel}
                      aria-label=${L.cancel}
                      title=${L.cancelTitle}
                    >
                      ${chatInputIcons.cancel()}
                    </button>
                  `
                : html`
                    ${
                      showVoiceButton
                        ? html`
                            <button
                              type="button"
                              class="chat-input-btn chat-input-voice ${this._listening ? "chat-input-voice--active" : ""}"
                              @click=${this._toggleVoice}
                              ?disabled=${this._composerLocked}
                              aria-label=${this._listening ? L.voiceStop : L.voiceStart}
                              aria-pressed=${this._listening}
                              title=${this._listening ? L.voiceStopTitle : L.voiceStartTitle}
                            >
                              ${this._listening ? chatInputIcons.stopDictation() : chatInputIcons.microphone()}
                            </button>
                          `
                        : nothing
                    }
                    <button
                      class="chat-input-btn chat-input-send"
                      @click=${this._submit}
                      ?disabled=${!this._canSend}
                      aria-label=${L.send}
                      title=${L.sendTitle}
                    >
                      ${chatInputIcons.send()}
                    </button>
                  `
            }
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "i-chat-input": ChatInput;
  }
}
