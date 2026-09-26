import type { ChatLabels, DeepPartial } from "./i18n.js";

export interface BlockRendererContext {
  /** Aborted when the owning message part is re-rendered or disconnected. */
  signal?: AbortSignal;
}

/**
 * How a `BlockRenderer`'s HTML output is handled before insertion.
 *
 * - `sanitized` (default): HTML passes through DOMPurify. Untrusted renderers
 *   show an escaped code block while streaming and their terminal output is
 *   sanitised.
 * - `trusted`: HTML bypasses DOMPurify. Use **only** when the renderer treats
 *   `code`, `lang`, and `info` as untrusted input and escapes every value
 *   before inserting it into HTML. Restricted to audited built-ins and
 *   capabilities that have been reviewed for injection safety.
 */
export type BlockRenderMode = "sanitized" | "trusted";

export interface BlockRenderer {
  /** Unique name for this renderer */
  name: string;
  /** Return true if this renderer handles the given fenced code block language */
  test: (lang: string) => boolean;
  /**
   * How the renderer output is handled. Defaults to `'sanitized'`.
   *
   * Prefer `mode` over the deprecated `trusted` boolean; when both are set,
   * `mode` wins.  `trusted: true` is equivalent to `mode: 'trusted'`.
   */
  mode?: BlockRenderMode;
  /**
   * @deprecated Use `mode: 'trusted'` instead. Kept for backward compatibility.
   */
  trusted?: boolean;
  /**
   * Render the code block content to an HTML string.
   * @param code - The raw text content of the fenced block.
   * @param lang - The first word of the info string (e.g. `"details"`).
   * @param info - The full info string after the opening fence markers (e.g. `"details My Title"`).
   */
  render?: (code: string, lang: string, info?: string) => string;
  /**
   * Async renderer. When provided, the fenced block renders a placeholder
   * (loading indicator) and replaces it when the promise resolves.
   * Use this for renderers that need to fetch external resources.
   */
  renderAsync?: (
    code: string,
    lang: string,
    info?: string,
    context?: BlockRendererContext,
  ) => Promise<string>;
}

export type RendererErrorKind = "block" | "part";
export type RendererErrorPhase = "match" | "render" | "render-async";

/** Detail carried by the bubbling `chat-renderer-error` event. */
export interface RendererErrorDetail {
  kind: RendererErrorKind;
  renderer: string;
  phase: RendererErrorPhase;
  error: unknown;
  partId?: string;
  partType?: string;
  language?: string;
  info?: string;
  code?: string;
}

/**
 * Renderer for a host-defined `x-*` {@link CustomPart}. Registered via
 * `registerPartRenderer` and matched by {@link PartRenderer.test} against the
 * part `type`. Provide **at least one** of `element` / `render`; when both are
 * present, `element` wins (it preserves the element instance across streaming
 * updates, so prefer it for stateful widgets).
 */
export interface PartRenderer {
  /** Unique name for this renderer. */
  name: string;
  /** Return true if this renderer handles the given custom part `type` (e.g. `"x-weather"`). */
  test: (type: string) => boolean;
  /**
   * Element mode (recommended). Name of a custom element to render as
   * `<tag .data=${part.data} .part=${part}>`. The host defines the element;
   * Lit keeps the same instance across updates and only patches the properties,
   * so streaming `updatePart` does not rebuild the DOM.
   */
  element?: string;
  /**
   * String mode. Return an HTML string for the part. Output is sanitised with
   * DOMPurify and patched in place via morphdom (same helper as `text` parts),
   * so it updates smoothly while streaming.
   */
  render?: (part: CustomPart) => string;
}

/** Who sent the message (layout + default styling). Viewer-relative: `self` = current user. */
export type ChatMessageRole = "self" | "peer" | "assistant" | "system";

// ── Structured message parts ──────────────────────────────────────────────────
//
// A message body is an ordered list of typed `parts` — the single source of truth
// for rendering. This is the model used by modern AI chat protocols (Anthropic
// content blocks, Vercel AI SDK message parts): text, reasoning, tool calls,
// todos, files, sources, and host-defined `x-*` parts all live side by side and
// stream/update independently. Plain text is just a `text` part; use the
// `textPart` / `reasoningPart` factories for the common cases.

/** Per-part lifecycle. Optional; defaults to `complete`. */
export type PartStatus =
  "pending" | "streaming" | "complete" | "error" | "cancelled";

/** Shared status vocabulary for ordered work items such as progress blocks and todos. */
export type TaskStatus = "done" | "active" | "error" | "pending" | "skipped";

/** Fields shared by every part. `id` must be stable for keyed render + targeted updates. */
export interface PartBase {
  id: string;
  status?: PartStatus;
  /** Arbitrary host data; the library never interprets this. */
  metadata?: Record<string, unknown>;
}

/** Plain markdown text segment. */
export interface TextPart extends PartBase {
  type: "text";
  text: string;
}

/** Model "thinking" segment, rendered as a collapsible reasoning block. */
export interface ReasoningPart extends PartBase {
  type: "reasoning";
  text: string;
}

/**
 * Tool-call lifecycle, aligned with the Vercel AI SDK vocabulary so host adapters
 * map cleanly from OpenAI `tool_calls` / Anthropic `tool_use`.
 */
export type ToolCallState =
  | "input-streaming"
  | "input-available"
  | "executing"
  | "output-available"
  | "output-error";

/** A single tool/function invocation and its result. Addressed by part `id`. */
export interface ToolCallPart extends PartBase {
  type: "tool-call";
  /** Protocol id (OpenAI `tool_call.id` / Anthropic `tool_use.id`). */
  toolCallId: string;
  toolName: string;
  /** Optional display title; defaults to `toolName`. */
  title?: string;
  /** Parsed arguments (may be partial while `input-streaming`). */
  args?: unknown;
  state: ToolCallState;
  /** Simple result payload (string / JSON-serialisable). */
  result?: unknown;
  /** Rich result rendered as nested parts (text + file + custom …). */
  resultParts?: MessagePart[];
  error?: string;
  /** Human-in-the-loop gate for high-impact tools. */
  approval?: "required" | "approved" | "rejected";
  durationMs?: number;
}

/** Binary/attachment part (image, pdf, audio …). */
export interface FilePart extends PartBase {
  type: "file";
  mediaType: string;
  /** Remote URL or a `data:` URL. */
  url?: string;
  /** Raw base64 (no prefix) when not using `url`. */
  data?: string;
  name?: string;
  size?: number;
}

/** Citation / source reference (e.g. RAG). */
export interface SourcePart extends PartBase {
  type: "source";
  url: string;
  title?: string;
  snippet?: string;
}

/** Status of one item in a {@link TodoPart}. */
export type TodoItemStatus = TaskStatus;

/** One stable, independently updateable item in a todo panel. */
export interface TodoItem {
  id: string;
  title: string;
  status: TodoItemStatus;
  description?: string;
}

/** Mutable fields accepted by `updateTodoItem()`. */
export type TodoItemPatch = Partial<Omit<TodoItem, "id">>;

/**
 * Structured, collapsible todo panel rendered inline with the surrounding
 * message parts. Progress is derived from `items`; expanded state stays local
 * to the element so data updates do not override the user's current view.
 */
export interface TodoPart extends PartBase {
  type: "todo";
  title?: string;
  items: TodoItem[];
  /** Monotonic version used to ignore stale async updates. */
  revision: number;
  /** Applied only when the element is first created. */
  defaultCollapsed?: boolean;
  /** Set to false to render status indicators without click interaction. */
  interactive?: boolean;
}

/**
 * Host-defined extension part. `type` must start with `x-` and is routed to a
 * {@link PartRenderer} registered via `registerPartRenderer` (matched by
 * `test(type)`). When no renderer matches, it falls back to a readable JSON dump.
 */
export interface CustomPart extends PartBase {
  type: `x-${string}`;
  data: unknown;
}

/** Discriminated union of all body parts. */
export type MessagePart =
  | TextPart
  | ReasoningPart
  | ToolCallPart
  | FilePart
  | SourcePart
  | TodoPart
  | CustomPart;

/** Runtime list of first-class message part types rendered by the library. */
export const BUILT_IN_MESSAGE_PART_TYPES = [
  "text",
  "reasoning",
  "tool-call",
  "todo",
  "file",
  "source",
] as const;

export type BuiltInMessagePartType =
  (typeof BUILT_IN_MESSAGE_PART_TYPES)[number];

/** Return true for library-owned part types. Host extensions use `x-*`. */
export function isBuiltInMessagePartType(
  type: string,
): type is BuiltInMessagePartType {
  return (BUILT_IN_MESSAGE_PART_TYPES as readonly string[]).includes(type);
}

/** Return true for host-defined extension part types. */
export function isCustomMessagePartType(type: string): type is `x-${string}` {
  return type.startsWith("x-");
}

// ── Generic type helpers for custom part types ─────────────────────────────

/**
 * Given a mapping of custom part type strings to their data shapes, produce
 * the corresponding typed {@link CustomPart} discriminated union.  Each
 * key–value pair becomes a narrowed `CustomPart` with the correct `data` type.
 *
 * @typeParam T — A record mapping `x-*` type strings to their data types.
 *
 * @example
 * ```ts
 * type MyParts = {
 *   'x-weather': { temp: number; humidity: number };
 *   'x-map': { lat: number; lng: number };
 * };
 *
 * type WeatherPart = CustomPartOf<MyParts>;  // { type: 'x-weather'; data: { temp: number; ... } }
 *                                             // | { type: 'x-map'; data: { lat: number; ... } }
 * ```
 */
export type CustomPartOf<T extends Record<`x-${string}`, unknown>> = {
  [K in keyof T & `x-${string}`]: CustomPart & { type: K; data: T[K] };
}[keyof T & `x-${string}`];

/**
 * Extract the part(s) matching a given type string from a message's parts array.
 *
 * @typeParam M — A message-like type with a `parts` array.
 * @typeParam T — A part `type` string to extract.
 *
 * @example
 * ```ts
 * type TextParts = PartOf<ChatMessage, 'text'>;        // TextPart
 * type ToolParts = PartOf<ChatMessage, 'tool-call'>;   // ToolCallPart
 * type CustomParts = PartOf<ChatMessage, 'x-weather'>; // CustomPart
 * ```
 */
export type PartOf<
  M extends { parts: readonly MessagePart[] },
  T extends MessagePart["type"],
> = Extract<M["parts"][number], { type: T }>;

/**
 * Extend the standard {@link MessagePart} union with typed custom parts.
 *
 * When `TExtraParts` is the default `{}` (empty mapping), this resolves to
 * plain `MessagePart` — fully backward-compatible.  When a mapping is
 * provided, the open-ended {@link CustomPart} is **replaced** by the narrowed
 * union from {@link CustomPartOf}.  Replacing rather than adding is what makes
 * `part.type === 'x-weather'` narrow `part.data` to the declared shape: leaving
 * `CustomPart` in the union would keep matching every `x-*` discriminant and
 * collapse `data` back to `unknown`.
 *
 * Declare a key as `unknown` (e.g. `{ 'x-legacy': unknown }`) to keep an
 * untyped escape hatch for parts whose payload is not known ahead of time.
 *
 * @typeParam TExtraParts — A mapping of `x-*` type strings to their data types.
 *
 * @example
 * ```ts
 * type MyParts = { 'x-weather': { temp: number } };
 * type AllParts = ExtendedMessagePart<MyParts>;
 * // TextPart | ReasoningPart | ToolCallPart | ... | CustomPart & { type: 'x-weather'; data: { temp: number } }
 * ```
 */
export type ExtendedMessagePart<
  TExtraParts extends Record<`x-${string}`, unknown> = {},
> = [keyof TExtraParts] extends [never]
  ? MessagePart
  : Exclude<MessagePart, CustomPart> | CustomPartOf<TExtraParts>;

/**
 * A {@link ChatMessage} whose `parts` carry typed custom extensions.
 *
 * Uses `Omit` + re-declaration rather than `ChatMessage & { parts: … }`: an
 * intersection would leave `parts` as `MessagePart[] & ExtendedMessagePart<T>[]`,
 * and discriminant narrowing does not distribute across an intersection of
 * unions, so `part.data` would stay `unknown`.
 *
 * Resolves to exactly `ChatMessage` for the default empty mapping.
 */
export type ExtendedChatMessage<
  TExtraParts extends Record<`x-${string}`, unknown> = {},
> = [keyof TExtraParts] extends [never]
  ? ChatMessage
  : Omit<ChatMessage, "parts"> & { parts: ExtendedMessagePart<TExtraParts>[] };

/**
 * Customisation for a message {@link ChatMessage.bookmark} entry.
 *
 * A `bookmark` marks a message so it appears in the floating bookmark rail
 * (`<i-chat-messages>`). The rail shows one short bar per bookmarked message,
 * in message order; hovering previews the message and clicking scrolls to it.
 */
export interface ChatBookmark {
  /**
   * Short label shown in the hover preview. When omitted, the preview falls
   * back to the message's plain text (see {@link getMessageText}).
   */
  label?: string;
}

export interface ChatMessage {
  id: string;
  role: ChatMessageRole;
  /**
   * Marks this message as a bookmark in the floating bookmark rail.
   *
   * - `true` — shown with a default label (the message's text preview).
   * - `{ label }` — shown with a custom short label.
   * - unset — never appears in the rail (the default for normal messages).
   */
  bookmark?: boolean | ChatBookmark;
  /**
   * Ordered, typed body parts — the single source of truth for rendering. Use
   * the {@link textPart} / {@link reasoningPart} / {@link todoPart} factories for
   * common cases, or push `tool-call` / `file` / `source` / `x-*` parts directly. An empty
   * array is valid (e.g. an error-only or streaming-placeholder message).
   */
  parts: MessagePart[];
  timestamp?: number;
  streaming?: boolean;
  /**
   * Optional avatar for this message only. When set (non-empty after trim), it replaces
   * the default avatar from `config` and overrides `self-avatar` / `peer-avatar` /
   * `assistant-avatar` slot templates for this row.
   *
   * Supported forms:
   * - Image URL (`https://…`) or path ending in a known image extension
   * - Data URL (`data:image/…;base64,…`)
   * - Raw base64 (no prefix): interpreted as PNG (`data:image/png;base64,…`); use a full data URL for JPEG/WebP
   * - Inline SVG (`<svg…>`…)
   * - Plain text or emoji (shown in the avatar circle)
   *
   * Inline SVG is sanitized before rendering. For fully trusted custom DOM,
   * prefer the role-specific avatar slots.
   */
  avatar?: string;
  /**
   * Whether `text` parts render inside a styled bubble (default `true`).
   *
   * Set to `false` for borderless content — the markdown body keeps its layout
   * and spacing but loses the background, padding, rounded corners, and shadow.
   * Useful for full-width assistant answers, inline notes, or hosts that already
   * provide their own surface. Error bubbles and other part types are unaffected.
   */
  bubble?: boolean;
  /** When set, the message is rendered as an error with this text as the description. */
  error?: string;
  /** Set to true when the stream was aborted before completion. */
  cancelled?: boolean;
  /** Response duration in milliseconds. Auto-tracked by the component when streaming completes; can also be set explicitly. */
  duration?: number;
  /**
   * Id of the message this one replies to. When set, the message is treated as a
   * reply and rendered in the compact "quote" style (avatar + content only, no
   * footer / reasoning / actions). Lets the host and the component both tell
   * whether a message is a reply.
   */
  parentId?: string;
}

/** Start/end pair for `date-range` fields in embedded fenced `form` blocks. */
export interface ChatFormDateRangeValue {
  start: string;
  end: string;
}

/** Field values from `i-chat-form` (aligned with `@bndynet/ichat-renderers` `FormSubmitDetail.values`). */
export type ChatFormFieldValues = Record<
  string,
  string | boolean | string[] | ChatFormDateRangeValue
>;

/**
 * `form-submit` event detail after `i-chat-part-host` adds the owning message.
 * Bubbles through `i-chat-messages` and `i-chat`.
 *
 * @deprecated Prefer the unified `part-action` event (`kind: 'form'`, `action: 'submit'`).
 * This compatibility event is kept for existing integrations and should only
 * be removed in a future major version.
 */
export interface ChatFormSubmitDetail {
  formId: string;
  title: string;
  values: ChatFormFieldValues;
  messageId: string;
  message: ChatMessage;
}

/**
 * `tool-action` event detail after `i-chat-part-host` adds message context.
 *
 * @deprecated Prefer the unified `part-action` event (`kind: 'tool-call'`).
 * This compatibility event is kept for existing integrations and should only
 * be removed in a future major version.
 */
export interface ToolActionDetail {
  action: "approve" | "reject";
  toolCallId: string;
  part: ToolCallPart;
  messageId: string;
  message: ChatMessage;
}

/**
 * `todo-action` event detail after `i-chat-part-host` adds message context.
 *
 * @deprecated Prefer the unified `part-action` event (`kind: 'todo'`).
 * This compatibility event is kept for existing integrations and should only
 * be removed in a future major version.
 */
export interface TodoActionDetail {
  action: "change-status";
  itemId: string;
  previousStatus: TodoItemStatus;
  status: TodoItemStatus;
  part: TodoPart;
  messageId: string;
  message: ChatMessage;
}

export type ChatPartActionKind = "form" | "todo" | "tool-call";

/**
 * Unified action event detail for interactions that originate from a rendered
 * message part. `kind` names the part domain; `action` names the specific user
 * intent. `detail` contains the compatibility event payload so hosts can
 * migrate from `form-submit` / `todo-action` / `tool-action` incrementally.
 */
export interface ChatPartActionDetail<TDetail = unknown> {
  kind: ChatPartActionKind;
  action: string;
  messageId: string;
  message: ChatMessage;
  partId?: string;
  partType?: MessagePart["type"];
  part?: MessagePart;
  payload: TDetail;
}

/**
 * Fired when a rendered message link is clicked. The event is cancelable:
 * call `preventDefault()` to stop the browser's normal link navigation.
 */
export interface ChatLinkClickDetail {
  href: string;
  rawHref: string;
  protocol: string;
  text: string;
  target: HTMLAnchorElement;
  messageId: string;
  message: ChatMessage;
  partId?: string;
  partType?: MessagePart["type"];
  originalEvent: MouseEvent;
}

/**
 * Fired when the visible message range of the message viewport changes while
 * scrolling. Consumers (e.g. `@bndynet/ichat-bookmarks`) use this to track
 * which messages the reader is currently looking at.
 */
export interface VisibleMessageChangeDetail {
  /** Id of the first (top-most) visible message. */
  messageId: string;
  /** Id of the last (bottom-most) visible message. */
  lastMessageId: string;
}

/** Strings for message list date separators (between day buckets). */
export interface DateSeparatorLabels {
  today: string;
  yesterday: string;
  /** `days` is always 2–7 (calendar days before “today”). */
  daysAgo: (days: number) => string;
  older: string;
}

/**
 * Minimal interface for a highlight.js instance.
 * Self-contained so consumers don't need to install highlight.js
 * unless they want syntax highlighting.
 */
export interface HighlightJs {
  getLanguage(name: string): { name: string } | undefined;
  highlight(code: string, options: { language: string }): { value: string };
}

export interface ChatConfig {
  /**
   * Virtualize long message lists with `@lit-labs/virtualizer`.
   *
   * - `true`: always use virtual scrolling.
   * - `false`: never use virtual scrolling.
   * - `'auto'` (default): automatically enable when messages exceed 500.
   *
   * When enabled, off-screen message elements are removed from the DOM
   * and recreated on demand.
   */
  virtualScroll?: boolean | "auto";
  /** Characters revealed per animation frame (default: 3) */
  streamingSpeed?: number;
  /** Default avatar for `role: 'self'` (text, emoji, or image URL) */
  selfAvatar?: string;
  /** Default avatar for `role: 'peer'` (text, emoji, or image URL) */
  peerAvatar?: string;
  /** Default avatar for assistant/system messages (text, emoji, or image URL) */
  assistantAvatar?: string;
  /**
   * Pending indicator shown before the first substantive part arrives.
   * - `'dots'` — animated bouncing dots (default)
   * - `'spinner'` — rotating spinner
   * - `'none'` — no indicator
   */
  pendingIndicator?: "dots" | "spinner" | "none";
  /**
   * Delay (ms) before the pending indicator appears. Prevents flickering for
   * near-instant responses. Default: 200.
   */
  pendingDelay?: number;
  /**
   * Non-empty list of URI protocols to keep in rendered links.
   * Values may include or omit the trailing colon (`myapp` and `myapp:` both work).
   * When omitted or empty, `http`, `https`, `mailto`, and `tel` are allowed.
   * Relative URLs and fragment links are always allowed. Add custom app
   * protocols explicitly when needed.
   */
  allowedLinkProtocols?: readonly string[];
  /**
   * Optional highlight.js instance for syntax highlighting in code blocks.
   * When omitted, code blocks render as plain escaped `<pre><code>` without
   * language-based highlighting.  Pass your own `highlight.js` import to keep
   * the bundle small (only the languages you register are included).
   *
   * @example
   * ```ts
   * import hljs from 'highlight.js/lib/core';
   * import typescript from 'highlight.js/lib/languages/typescript';
   * hljs.registerLanguage('typescript', typescript);
   * chat.config = { ...chat.config, highlightJs: hljs };
   * ```
   */
  highlightJs?: HighlightJs;
  /**
   * BCP 47 locale for built-in UI: all text strings (see {@link ChatLabels}),
   * per-message timestamps, and assistant **duration**
   * (`Intl.NumberFormat` / `Intl.DurationFormat` where available).
   * Built-ins: `en` (default), `zh` / `zh-CN` (Chinese). Unknown locales fall back to English;
   * timestamp and duration still use this tag with the runtime `Intl` implementation.
   */
  locale?: string;
  /**
   * Partial overrides merged on top of the full string dictionary chosen via
   * `locale`. Provide only the sections / keys you want to change.
   */
  labels?: DeepPartial<ChatLabels>;
}

export const DEFAULT_CONFIG: Required<
  Omit<ChatConfig, "labels" | "allowedLinkProtocols" | "highlightJs">
> = {
  virtualScroll: "auto" as const,
  streamingSpeed: 3,
  selfAvatar: "",
  peerAvatar: "",
  assistantAvatar: "",
  locale: "en",
  pendingIndicator: "dots",
  pendingDelay: 200,
};

/**
 * Plain-text view of a message for copy / search / persistence.
 * Joins the text of all `text` parts.
 */
export function getMessageText(message: ChatMessage): string {
  return (message.parts ?? [])
    .filter((p): p is TextPart => p.type === "text")
    .map((p) => p.text)
    .join("\n\n");
}

let _partSeq = 0;
/** Monotonic, collision-resistant part id (`part-<n>`). */
export function nextPartId(prefix = "part"): string {
  return `${prefix}-${++_partSeq}`;
}

/** Options shared by the part factories. */
export type PartFactoryOptions = Pick<PartBase, "id" | "status" | "metadata">;

/** Optional display and lifecycle fields accepted by {@link todoPart}. */
export type TodoPartOptions = Partial<PartFactoryOptions> &
  Partial<
    Pick<TodoPart, "title" | "revision" | "defaultCollapsed" | "interactive">
  >;

/** Build a {@link TextPart}. Generates an `id` when one is not supplied. */
export function textPart(
  text: string,
  opts: Partial<PartFactoryOptions> = {},
): TextPart {
  return {
    type: "text",
    id: opts.id ?? nextPartId("text"),
    text,
    ...stripId(opts),
  };
}

/** Build a {@link ReasoningPart}. Generates an `id` when one is not supplied. */
export function reasoningPart(
  text: string,
  opts: Partial<PartFactoryOptions> = {},
): ReasoningPart {
  return {
    type: "reasoning",
    id: opts.id ?? nextPartId("reasoning"),
    text,
    ...stripId(opts),
  };
}

/** Build a {@link TodoPart}. Generates an `id` and starts at revision `0`. */
export function todoPart(
  items: TodoItem[],
  opts: TodoPartOptions = {},
): TodoPart {
  const {
    id,
    title,
    revision = 0,
    defaultCollapsed,
    interactive,
    status,
    metadata,
  } = opts;
  return {
    type: "todo",
    id: id ?? nextPartId("todo"),
    items,
    revision,
    title,
    defaultCollapsed,
    interactive,
    status,
    metadata,
  };
}

function stripId(
  opts: Partial<PartFactoryOptions>,
): Omit<Partial<PartFactoryOptions>, "id"> {
  const { id: _ignored, ...rest } = opts;
  return rest;
}
