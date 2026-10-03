<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import "@bndynet/ichat";
import { nextPartId, textPart } from "@bndynet/ichat";
import { nextId } from "../../composables/demo-data.js";
import ExampleCodeDrawer from "../../components/ExampleCodeDrawer.vue";
import attachmentsExample from "../../examples/builtin/attachments.md?raw";

const chatRef = ref(null);
const chatConfig = {
  allowedLinkProtocols: ["http", "https", "mailto", "tel", "blob"],
};

const attachmentOptions = {
  accept: "image/*,.pdf,.txt",
  maxFiles: 5,
  maxFileBytes: 5 * 1024 * 1024,
};
const messageUrls = new Set();

function makeFilePart(file) {
  const mediaType = file.type || "application/octet-stream";
  const blob = mediaType.startsWith("image/")
    ? file
    : new Blob([file], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  messageUrls.add(url);
  return {
    id: nextPartId("file"),
    type: "file",
    mediaType,
    name: file.name,
    size: file.size,
    url,
  };
}

function handleSend({ detail: { content, files = [] } }) {
  const parts = content ? [textPart(content)] : [];
  parts.push(...files.map(makeFilePart));
  chatRef.value.addMessage({
    id: nextId(),
    role: "self",
    parts,
    timestamp: Date.now(),
  });
  if (files.length === 0) return;

  chatRef.value.addMessage({
    id: nextId(),
    role: "assistant",
    parts: [textPart("Attachments received.")],
    timestamp: Date.now(),
  });
}

onMounted(async () => {
  await nextTick();
  chatRef.value?.addMessage({
    id: "attachments-intro",
    role: "assistant",
    parts: [
      textPart(
        "Choose or paste up to **5 images, PDFs, or text files** (5 MiB each). Previews appear above the message field.",
      ),
    ],
    timestamp: Date.now(),
  });
});

onBeforeUnmount(() => {
  for (const url of messageUrls) URL.revokeObjectURL(url);
  messageUrls.clear();
});
</script>

<template>
  <i-chat
    ref="chatRef"
    enable-attachments
    :attachmentOptions.prop="attachmentOptions"
    :config="chatConfig"
    @send="handleSend"
  />
  <ExampleCodeDrawer
    title="Attachments code example"
    :content="attachmentsExample"
  />
</template>
