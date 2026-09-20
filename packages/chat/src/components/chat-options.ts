import { LitElement, html, unsafeCSS, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { setVersionAttribute } from "../version.js";
import type { ChatOptionsOption, ChatOptionsResolvedRequest } from "./chat.js";
import type { OptionsLabels } from "@bndynet/ichat-messages";
import styles from "../styles/chat-options.scss";

/**
 * `<i-chat-options>` — A composer-area option form that supports a
 * single-select list, a multi-select list, and an optional free-text input.
 * While active it replaces the composer area, exactly like
 * `<i-chat-confirmation>`.
 *
 * @fires options-settle — `{ detail: { action: 'confirm' | 'cancel', selected, custom? } }`
 */
@customElement("i-chat-options")
export class ChatOptions extends LitElement {
  static styles = unsafeCSS(styles);

  private _focusFrame?: number;

  /** The active option form request to display. */
  @property({ attribute: false }) request!: ChatOptionsResolvedRequest;

  /** Localized UI strings; falls back to English when omitted. */
  @property({ attribute: false }) labels?: OptionsLabels;

  @state() private _selected: string[] = [];
  @state() private _custom = "";
  @state() private _error = false;

  override connectedCallback(): void {
    super.connectedCallback();
    setVersionAttribute(this);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has("request")) {
      this._reset();
      this._scheduleInitialFocus(this.request.id);
    }
  }

  override disconnectedCallback(): void {
    if (this._focusFrame !== undefined) {
      cancelAnimationFrame(this._focusFrame);
      this._focusFrame = undefined;
    }
    super.disconnectedCallback();
  }

  private _reset(): void {
    this._selected = [];
    this._custom = "";
    this._error = false;
  }

  private _scheduleInitialFocus(requestId: string): void {
    if (this._focusFrame !== undefined) {
      cancelAnimationFrame(this._focusFrame);
    }
    this._focusFrame = requestAnimationFrame(() => {
      this._focusFrame = undefined;
      if (!this.isConnected || this.request.id !== requestId) return;
      const root = this.renderRoot;
      const firstOption = root.querySelector<HTMLElement>(
        ".chat-options__option",
      );
      const customInput = root.querySelector<HTMLElement>(
        ".chat-options__custom-input",
      );
      (customInput ?? firstOption)?.focus();
    });
  }

  private _handleKeydown(e: KeyboardEvent): void {
    const section = e.currentTarget as HTMLElement;

    if (e.key === "Escape") {
      e.preventDefault();
      this._settle("cancel");
      return;
    }

    // Focus trap: wrap Tab / Shift+Tab within the dialog.
    if (e.key === "Tab") {
      const focusable = section.querySelectorAll<HTMLElement>(
        'button, [href], input, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const root = section.getRootNode();
      const activeElement =
        root instanceof ShadowRoot
          ? root.activeElement
          : document.activeElement;

      if (e.shiftKey && activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  private _optionValue(option: ChatOptionsOption): string {
    return option.value ?? option.label;
  }

  private _isSelected(value: string): boolean {
    return this._selected.includes(value);
  }

  private _toggle(value: string): void {
    if (this.request.multiSelect) {
      this._selected = this._isSelected(value)
        ? this._selected.filter((item) => item !== value)
        : [...this._selected, value];
    } else {
      this._selected = [value];
    }
    this._error = false;
  }

  private _hasAnswer(): boolean {
    return this._selected.length > 0 || this._custom.trim() !== "";
  }

  private _settleConfirm(): void {
    if (this.request.required !== false && !this._hasAnswer()) {
      this._error = true;
      return;
    }
    const custom = this._custom.trim();
    this._dispatchSettle("confirm", {
      selected: [...this._selected],
      ...(custom === "" ? {} : { custom }),
    });
  }

  private _settle(action: "confirm" | "cancel"): void {
    if (action === "confirm") {
      this._settleConfirm();
      return;
    }
    this._dispatchSettle("cancel");
  }

  private _dispatchSettle(
    action: "confirm" | "cancel",
    value?: { selected: string[]; custom?: string },
  ): void {
    this.dispatchEvent(
      new CustomEvent("options-settle", {
        detail: { action, ...(value ?? {}) },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _renderOption(option: ChatOptionsOption) {
    const value = this._optionValue(option);
    const selected = this._isSelected(value);

    return html`
      <button
        type="button"
        class="chat-options__option"
        aria-pressed=${selected ? "true" : "false"}
        @click=${() => this._toggle(value)}
      >
        <span class="chat-options__marker" aria-hidden="true"></span>
        <span class="chat-options__copy">
          <span class="chat-options__label">${option.label}</span>
          ${
            option.description
              ? html`<span class="chat-options__option-description">
                  ${option.description}
                </span>`
              : nothing
          }
        </span>
      </button>
    `;
  }

  render() {
    const request = this.request;
    const labels = this.labels;
    const multi = request.multiSelect === true;
    const allowCustom = request.allowCustomInput === true;
    const options = request.options ?? [];

    return html`
      <section
        class="chat-options chat-options--${multi ? "multi" : "single"}"
        role="dialog"
        aria-modal="true"
        aria-label=${request.title}
        @keydown=${this._handleKeydown}
      >
        <div class="chat-options__body">
          <div class="chat-options__title">${request.title}</div>
          ${
            request.description
              ? html`<div class="chat-options__description">
                  ${request.description}
                </div>`
              : nothing
          }
        </div>

        <div class="chat-options__options">
          ${options.map((option) => this._renderOption(option))}
        </div>

        ${
          allowCustom
            ? html`
                <div class="chat-options__custom">
                  <textarea
                    class="chat-options__custom-input"
                    rows="1"
                    .value=${this._custom}
                    placeholder=${
                      request.customInputPlaceholder ??
                      labels?.customInput ??
                      "Type your own answer…"
                    }
                    @input=${(e: InputEvent) => {
                      this._custom = (e.target as HTMLTextAreaElement).value;
                      this._error = false;
                    }}
                  ></textarea>
                </div>
              `
            : nothing
        }

        <div class="chat-options__feedback" role="status">
          ${this._error ? (labels?.requiredHint ?? "Select an option or type an answer.") : ""}
        </div>

        <div class="chat-options__actions">
          <button
            type="button"
            class="chat-options__btn chat-options__btn--cancel"
            @click=${() => this._settle("cancel")}
          >
            ${request.cancelLabel || labels?.cancel || "Cancel"}
          </button>
          <button
            type="button"
            class="chat-options__btn chat-options__btn--confirm"
            @click=${() => this._settle("confirm")}
          >
            ${request.confirmLabel || labels?.confirm || "Confirm"}
          </button>
        </div>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "i-chat-options": ChatOptions;
  }
}
