/**
 * OptionsController — built-in option form over the shared composer
 * interaction queue.
 *
 * It is the structured-input sibling of {@link ConfirmationController}: it
 * exposes a single-select / multi-select / optional free-text prompt that
 * occupies the composer area while active and shares the FIFO ordering,
 * cancellation, and settlement owned by {@link ComposerInteractionController}.
 */

import type { ReactiveController, ReactiveControllerHost } from "lit";
import type {
  ChatOptionsRequest,
  ChatOptionsResolvedRequest,
  ChatOptionsAction,
  ChatOptionsResult,
  ChatOptionsChangeDetail,
  ChatOptionsSettleValue,
} from "../components/chat.js";
import { ComposerInteractionController } from "./composer-interaction-controller.js";
import type {
  InternalComposerInteractionChangeDetail,
  InternalComposerInteractionRequest,
  InternalComposerInteractionResult,
} from "./composer-interaction-types.js";

const USER_CANCEL_REASON = "options-user-cancel";
const CLEAR_CANCEL_REASON = "options-cleared";

export type PendingOptions = {
  request: ChatOptionsResolvedRequest;
};

export class OptionsController implements ReactiveController {
  private readonly _host: ReactiveControllerHost & {
    dispatchEvent(event: Event): boolean;
    requestUpdate(): void;
  };
  private readonly _composer: ComposerInteractionController;
  private readonly _mappedResults = new WeakMap<
    InternalComposerInteractionResult,
    ChatOptionsResult
  >();
  private _idSeq = 0;
  private _queueIdSeq = 0;

  constructor(
    host: OptionsController["_host"],
    composer = new ComposerInteractionController(host),
  ) {
    this._host = host;
    this._composer = composer;
    this._composer.addEventListener("result", this._handleComposerResult);
    this._composer.addEventListener("change", this._handleComposerChange);
    host.addController(this);
  }

  hostConnected(): void {
    /* no-op */
  }

  hostDisconnected(): void {
    // The shared ComposerInteractionController owns disconnect cancellation.
  }

  /** The currently active option form wrapper, or null. */
  get active(): PendingOptions | null {
    const request = this.activeRequest;
    return request ? { request } : null;
  }

  /** The active option form request (or null), for template binding. */
  get activeRequest(): ChatOptionsResolvedRequest | null {
    return this._optionsRequest(this._composer.active);
  }

  /** Number of queued option forms, excluding the active item. */
  get queueLength(): number {
    return this._optionsQueue(this._composer.queue).length;
  }

  // ── Public API ─────────────────────────────────

  /**
   * Enqueue an option form through the shared composer interaction FIFO.
   */
  request(req: ChatOptionsRequest): Promise<ChatOptionsResult> {
    const normalized: ChatOptionsResolvedRequest = {
      ...req,
      id: req.id?.trim() || this._nextId(),
    };

    return this._composer
      .request({
        id: this._queueId(normalized.id),
        kind: "options",
        payload: normalized,
        ariaLabel: normalized.title,
      })
      .then(
        (result) => this._mappedResults.get(result) ?? this._resultFor(result),
      );
  }

  /**
   * Resolve the active option form and advance the shared queue. A confirm
   * action carries the structured selection and optional custom text.
   */
  settle(action: ChatOptionsAction, value?: ChatOptionsSettleValue): void {
    const active = this._composer.active;
    if (!active) return;
    const request = this._optionsRequest(active);
    if (!request) return;

    if (action === "confirm") {
      this._composer.completeActive(active.id, value ?? { selected: [] });
    } else {
      this._composer.cancel(active.id, USER_CANCEL_REASON);
    }
  }

  /** Cancel active and queued option forms without touching other kinds. */
  cancelAll(): void {
    this._composer.cancelWhere(
      (request) => request.kind === "options",
      CLEAR_CANCEL_REASON,
    );
  }

  // ── Internals ─────────────────────────────────────

  private readonly _handleComposerResult = (event: Event): void => {
    const internal = (event as CustomEvent<InternalComposerInteractionResult>)
      .detail;
    if (internal.request.kind !== "options") return;

    const result = this._resultFor(internal);
    this._mappedResults.set(internal, result);

    const userDecision =
      internal.status === "completed" ||
      (internal.status === "cancelled" &&
        internal.reason === USER_CANCEL_REASON);
    if (!userDecision) return;

    this._host.dispatchEvent(
      new CustomEvent<ChatOptionsResult>("options-decision", {
        detail: result,
        bubbles: true,
        composed: true,
      }),
    );
  };

  private readonly _handleComposerChange = (event: Event): void => {
    const internal = (
      event as CustomEvent<InternalComposerInteractionChangeDetail>
    ).detail;
    const queue = this._optionsQueue(internal.queue);

    this._host.dispatchEvent(
      new CustomEvent<ChatOptionsChangeDetail>("options-change", {
        detail: {
          active: this._optionsRequest(internal.active),
          queue,
          queueLength: queue.length,
        },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private _optionsQueue(
    requests: InternalComposerInteractionRequest[],
  ): ChatOptionsResolvedRequest[] {
    return requests.flatMap((request) => {
      const options = this._optionsRequest(request);
      return options ? [options] : [];
    });
  }

  private _optionsRequest(
    request: InternalComposerInteractionRequest | null,
  ): ChatOptionsResolvedRequest | null {
    if (!request || request.kind !== "options") return null;
    return request.payload as ChatOptionsResolvedRequest;
  }

  private _resultFor(
    result: InternalComposerInteractionResult,
  ): ChatOptionsResult {
    const request = this._optionsRequest(result.request);
    if (!request) {
      throw new Error("Expected an options interaction result.");
    }

    const action: ChatOptionsAction =
      result.status === "completed" ? "confirm" : "cancel";
    const value = (
      result.status === "completed" ? result.value : {}
    ) as Partial<ChatOptionsSettleValue>;

    return {
      id: request.id,
      action,
      confirmed: action === "confirm",
      selected: Array.isArray(value.selected)
        ? value.selected.filter(
            (item): item is string => typeof item === "string",
          )
        : [],
      custom:
        typeof value.custom === "string" && value.custom !== ""
          ? value.custom
          : undefined,
      request,
    };
  }

  private _nextId(): string {
    this._idSeq += 1;
    return `options-${Date.now().toString(36)}-${this._idSeq.toString(36)}`;
  }

  /**
   * Keep caller-provided option form IDs public while satisfying the shared
   * controller's unique pending-ID invariant (mirrors confirmation).
   */
  private _queueId(publicId: string): string {
    if (!this._hasPendingQueueId(publicId)) return publicId;

    let queueId: string;
    do {
      this._queueIdSeq += 1;
      queueId = `options-queue-${Date.now().toString(36)}-${this._queueIdSeq.toString(36)}`;
    } while (this._hasPendingQueueId(queueId));
    return queueId;
  }

  private _hasPendingQueueId(id: string): boolean {
    return (
      this._composer.active?.id === id ||
      this._composer.queue.some((request) => request.id === id)
    );
  }
}
