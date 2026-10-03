# @bndynet/ichat-input

Lit Web Component for chat text input. Auto-resize textarea, send button, streaming cancel, and keyboard shortcuts.

## Install

```bash
npm install @bndynet/ichat-input
```

## Component

| Tag              | Description                                              |
| ---------------- | -------------------------------------------------------- |
| `<i-chat-input>` | Multi-line auto-resize textarea with send/cancel buttons |

## Features

- Auto-resize textarea
- Enter to send, Shift+Enter for newline
- Send / Cancel buttons
- Streaming stop support
- Optional file picker, paste, previews, and validation
- `busy` state that blocks send and voice input while preserving draft editing
- i18n-ready

## Busy and streaming

Use `busy` for the submission lock and `streaming` to select the Cancel button:

```js
const input = document.querySelector("i-chat-input");

input.busy = true; // send/voice are locked; textarea remains editable
input.streaming = true; // Cancel replaces Send
```

When `<i-chat-input>` is bundled inside `<i-chat>`, these properties are wired automatically.

## Attachments

Use `<i-chat-input enable-attachments>` to show the file picker and handle pasted files in the textarea. Pending images show a thumbnail, and all files show their name. Set the `attachmentOptions` property with any combination of `accept` (comma-separated MIME types, MIME wildcards, or filename extensions), `maxFileBytes`, and `maxFiles`. Omitted options impose no limit; selection and paste apply the same rules.

The `send` event carries `{ content, files? }` (`ChatSendDetail`). File-only sends have an empty `content` string. The `files` array contains the original files for the host to upload or handle. Configure translated attachment labels and errors through `locale` and `labels`.

If the same composer is used for multiple conversations, set `conversationId` (HTML attribute `conversation-id`) to the active conversation's ID. Changing the ID clears its text and file draft.

## License

MIT
