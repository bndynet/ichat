## Attach, preview, and remove files

`slot="actions"` is host-owned, so draft attachments stay in your state. Render a picker and removable chips beside the default composer controls, then turn each pending file into a `file` part when `send` fires.

```js
import "@bndynet/ichat";
import { nextPartId, textPart } from "@bndynet/ichat";

const chat = document.querySelector("i-chat");
// `blob:` URLs are host-created. Allow them if non-image files should stay
// downloadable from the rendered `file` part before you upload them.
chat.config = {
  allowedLinkProtocols: ["http", "https", "mailto", "tel", "blob"],
};

const actions = document.createElement("div");
actions.slot = "actions";

const picker = document.createElement("input");
picker.type = "file";
picker.multiple = true;
picker.hidden = true;

const attach = document.createElement("button");
attach.type = "button";
attach.textContent = "Attach";

const list = document.createElement("ul");
const pending = new Map();

attach.addEventListener("click", () => picker.click());

picker.addEventListener("change", () => {
  for (const file of picker.files ?? []) {
    const id = crypto.randomUUID();
    const url = URL.createObjectURL(file);
    pending.set(id, { file, url });

    const item = document.createElement("li");
    if (file.type.startsWith("image/")) {
      const img = document.createElement("img");
      img.src = url;
      img.alt = "";
      img.width = 24;
      img.height = 24;
      item.append(img);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${file.name}`);
    remove.addEventListener("click", () => {
      pending.delete(id);
      URL.revokeObjectURL(url);
      item.remove();
    });

    item.append(file.name, remove);
    list.append(item);
  }
  // Allow selecting the same file again later.
  picker.value = "";
});

actions.append(picker, attach, list);
chat.append(actions);

chat.addEventListener("send", (event) => {
  const files = [...pending.values()];
  pending.clear();
  list.replaceChildren();

  const parts = [textPart(event.detail.content)];
  for (const { file, url } of files) {
    parts.push({
      id: nextPartId("file"),
      type: "file",
      mediaType: file.type || "application/octet-stream",
      name: file.name,
      size: file.size,
      url, // Upload first and use the returned HTTPS URL in production.
    });
  }

  chat.addMessage({
    id: `msg-${Date.now()}`,
    role: "self",
    parts,
    timestamp: Date.now(),
  });

  // Continue with your normal backend / streaming flow here.
});
```

Images render inline in the message; other MIME types become download links. Deleting before send is pure host state — remove the entry and revoke the object URL. No library changes are needed.

## Keep the normal send flow

The default composer still emits `send`; the attachment list only adds `file` parts to the self message.

```js
chat.addEventListener("send", (event) => {
  console.log("Send message:", event.detail.content);
});
```
