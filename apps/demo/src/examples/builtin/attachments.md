## Choose or paste files

Enable attachments on the default composer. Select files with **Add files** or paste them into the textarea. The composer shows removable image previews and filenames above the textarea and applies the same options to both sources.

```html
<i-chat enable-attachments></i-chat>
```

```js
import "@bndynet/ichat";
import { nextPartId, textPart } from "@bndynet/ichat";

const chat = document.querySelector("i-chat");
chat.attachmentOptions = {
  accept: "image/*,.pdf,.txt",
  maxFiles: 5,
  maxFileBytes: 5 * 1024 * 1024,
};

chat.addEventListener("send", async ({ detail: { content, files = [] } }) => {
  const parts = content ? [textPart(content)] : [];
  for (const file of files) {
    parts.push({
      id: nextPartId("file"),
      type: "file",
      mediaType: file.type || "application/octet-stream",
      name: file.name,
      size: file.size,
      url: await uploadFile(file), // Your application's upload function.
    });
  }
  chat.addMessage({
    id: crypto.randomUUID(),
    role: "self",
    parts,
    timestamp: Date.now(),
  });
});
```

Omit any option to leave that limit unset. A file-only submission has an empty `content` string. Images render inline in the message, and other file parts display as links. The demo uses in-memory URLs for sent files.
