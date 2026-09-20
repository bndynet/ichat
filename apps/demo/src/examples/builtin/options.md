## Request an option form

Call `requestOptions()` on an `i-chat` element when an action needs the user
to pick from a list, pick several values, or type their own answer. The
returned promise resolves with the structured result after the user confirms or
cancels.

```js
import "@bndynet/ichat";

const chat = document.querySelector("i-chat");

const result = await chat.requestOptions({
  title: "Which report do you want?",
  description: "Choose one, or type your own.",
  options: [
    { label: "Quarterly summary", description: "Aggregated Q3 metrics" },
    { label: "Weekly digest", description: "Last 7 days" },
  ],
  allowCustomInput: true,
  customInputPlaceholder: "Or name a custom report…",
});

if (result.confirmed) {
  console.log("Selection:", result.selected);
  console.log("Custom text:", result.custom);
}
```

## Multi-select

Set `multiSelect: true` to let the user pick more than one option.

```js
const result = await chat.requestOptions({
  title: "Which channels?",
  options: [
    { label: "Email", value: "email" },
    { label: "Slack", value: "slack" },
    { label: "SMS", value: "sms" },
  ],
  multiSelect: true,
});

console.log("Channels:", result.selected); // e.g. ["email", "slack"]
```

## Free-input only

Omit `options` and set `allowCustomInput: true` for a plain free-text prompt.

```js
const result = await chat.requestOptions({
  title: "Name the new workspace",
  allowCustomInput: true,
});

console.log("Workspace name:", result.custom);
```

## Observe option form state

The component emits lifecycle events so surrounding UI can reflect the active
request and queue length.

```js
chat.addEventListener("options-change", (event) => {
  const { active, queueLength } = event.detail;
  console.log("Active options:", active?.title ?? "none");
  console.log("Queued options:", queueLength);
});

chat.addEventListener("options-decision", (event) => {
  const { request, selected, custom } = event.detail;
  console.log(request.title, selected, custom);
});
```
