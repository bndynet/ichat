<script setup>
import { ElButton, ElIcon, ElMessage } from "element-plus";
import { Close, Document, Paperclip } from "@element-plus/icons-vue";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import "@bndynet/ichat";
import { nextPartId, textPart } from "@bndynet/ichat";
import { reply } from "../../composables/demo-data.js";
import ExampleCodeDrawer from "../../components/ExampleCodeDrawer.vue";
import inputActionsExample from "../../examples/slots/input-actions.md?raw";

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const chatRef = ref(null);
const fileInputRef = ref(null);
const attachments = ref([]);
const isReading = ref(false);

/**
 * Rendered links only keep http(s)/mailto/tel by default. Pending non-image
 * attachments use a host-created `blob:` URL so they stay downloadable until
 * the host uploads the file and replaces the URL.
 */
const chatConfig = {
  allowedLinkProtocols: ["http", "https", "mailto", "tel", "blob"],
};

const canAttach = computed(
  () => !isReading.value && attachments.value.length < MAX_FILES,
);

let attachmentSeq = 0;
/** Object URLs that belong to sent messages, revoked when this page unmounts. */
const sentObjectUrls = new Set();

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function pickFiles() {
  if (!canAttach.value) return;
  fileInputRef.value?.click();
}

async function onFilesPicked(event) {
  const input = event.target;
  const files = Array.from(input.files ?? []);
  // Reset so picking the same file again still fires `change`.
  input.value = "";
  if (files.length === 0) return;

  const remaining = MAX_FILES - attachments.value.length;
  if (remaining <= 0) {
    ElMessage.warning(`You can attach up to ${MAX_FILES} files.`);
    return;
  }
  if (files.length > remaining) {
    ElMessage.warning(`Only ${remaining} more file(s) can be attached.`);
  }

  isReading.value = true;
  try {
    for (const file of files.slice(0, remaining)) {
      if (file.size > MAX_FILE_BYTES) {
        ElMessage.warning(`${file.name} is larger than 5 MB and was skipped.`);
        continue;
      }

      const mediaType = file.type || "application/octet-stream";
      const isImage = mediaType.startsWith("image/");
      try {
        // Images stay as data URLs so the message remains self-contained.
        // Other MIME types use a blob URL and become download links.
        const dataUrl = isImage ? await readFileAsDataUrl(file) : "";
        const objectUrl = isImage ? "" : URL.createObjectURL(file);
        attachments.value.push({
          id: `attachment-${++attachmentSeq}`,
          name: file.name || "attachment",
          size: file.size,
          mediaType,
          isImage,
          previewUrl: dataUrl,
          partUrl: isImage ? dataUrl : objectUrl,
          objectUrl,
        });
      } catch (error) {
        ElMessage.error(String(error?.message ?? error));
      }
    }
  } finally {
    isReading.value = false;
  }
}

function releaseAttachment(attachment) {
  if (attachment.objectUrl) URL.revokeObjectURL(attachment.objectUrl);
}

function removeAttachment(id) {
  const attachment = attachments.value.find((item) => item.id === id);
  if (!attachment) return;
  releaseAttachment(attachment);
  attachments.value = attachments.value.filter((item) => item.id !== id);
}

function handleSend(e) {
  const content = e.detail.content;
  const pending = attachments.value;
  if (pending.length === 0) {
    reply(chatRef, content);
    return;
  }

  const parts = [textPart(content)];
  for (const attachment of pending) {
    parts.push({
      id: nextPartId("file"),
      type: "file",
      mediaType: attachment.mediaType,
      name: attachment.name,
      size: attachment.size,
      url: attachment.partUrl,
    });
  }

  reply(chatRef, content, { parts });
  attachments.value = [];
  for (const attachment of pending) {
    if (attachment.objectUrl) sentObjectUrls.add(attachment.objectUrl);
  }
}

onMounted(async () => {
  await nextTick();
  chatRef.value?.addMessage({
    id: "input-actions-intro",
    role: "assistant",
    parts: [
      textPart(
        "Attach files with **Attach**; pending files appear in the composer toolbar as removable chips. Type a message and press **Send** to turn each file into a `file` part on your message — images render inline, other types render as download links.",
      ),
    ],
    timestamp: Date.now(),
  });
});

onBeforeUnmount(() => {
  for (const attachment of attachments.value) releaseAttachment(attachment);
  attachments.value = [];
  for (const url of sentObjectUrls) URL.revokeObjectURL(url);
  sentObjectUrls.clear();
});
</script>

<template>
  <i-chat ref="chatRef" :config="chatConfig" @send="handleSend">
    <div slot="actions" class="composer-actions">
      <input
        ref="fileInputRef"
        class="composer-file-input"
        type="file"
        multiple
        @change="onFilesPicked"
      />
      <el-button
        size="small"
        :icon="Paperclip"
        text
        bg
        :disabled="!canAttach"
        :title="canAttach ? 'Attach files' : 'Attachment limit reached'"
        @click="pickFiles"
      >
        Attach
        <span v-if="attachments.length" class="composer-actions-count">{{
          attachments.length
        }}</span>
      </el-button>
      <TransitionGroup
        v-if="attachments.length"
        name="attachment"
        tag="ul"
        class="attachment-list"
        aria-label="Pending attachments"
      >
        <li
          v-for="attachment in attachments"
          :key="attachment.id"
          class="attachment-chip"
        >
          <img
            v-if="attachment.isImage"
            class="attachment-thumb"
            :src="attachment.previewUrl"
            alt=""
          />
          <span
            v-else
            class="attachment-thumb attachment-thumb--file"
            aria-hidden="true"
          >
            <el-icon><Document /></el-icon>
          </span>
          <span class="attachment-meta">
            <span class="attachment-name" :title="attachment.name">{{
              attachment.name
            }}</span>
            <span class="attachment-size">{{
              formatSize(attachment.size)
            }}</span>
          </span>
          <button
            type="button"
            class="attachment-remove"
            :aria-label="`Remove ${attachment.name}`"
            :title="`Remove ${attachment.name}`"
            @click="removeAttachment(attachment.id)"
          >
            <el-icon><Close /></el-icon>
          </button>
        </li>
      </TransitionGroup>
    </div>
  </i-chat>
  <ExampleCodeDrawer
    title="Input actions code example"
    :content="inputActionsExample"
  />
</template>

<style scoped>
.composer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.composer-file-input {
  display: none;
}

.composer-actions :deep(.el-button) {
  flex: none;
  margin-left: 0;
}

.composer-actions-count {
  display: inline-grid;
  min-width: 16px;
  height: 16px;
  margin-left: 4px;
  padding: 0 4px;
  border-radius: 999px;
  place-items: center;
  background: var(--chat-primary, #2563eb);
  color: #fff;
  font-size: 10px;
  line-height: 1;
}

.attachment-list {
  display: flex;
  flex: 1 1 auto;
  gap: 6px;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  padding: 2px 0;
  overflow-x: auto;
  overflow-y: hidden;
  list-style: none;
  scrollbar-width: thin;
}

.attachment-chip {
  display: inline-flex;
  flex: none;
  gap: 6px;
  align-items: center;
  max-width: 220px;
  padding: 3px 4px 3px 3px;
  border: 1px solid var(--chat-border, #e5e7eb);
  border-radius: 999px;
  background: var(--chat-surface, #fff);
  color: var(--chat-text, #1a1a2e);
  font-size: 12px;
  line-height: 1.2;
}

.attachment-thumb {
  display: grid;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  place-items: center;
  overflow: hidden;
  background: var(--el-fill-color-light, #f3f4f6);
  object-fit: cover;
}

.attachment-thumb--file {
  color: var(--chat-text-secondary, #6b7280);
  font-size: 14px;
}

.attachment-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}

.attachment-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.attachment-size {
  color: var(--chat-text-secondary, #6b7280);
  font-size: 10px;
  white-space: nowrap;
}

.attachment-remove {
  display: grid;
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  place-items: center;
  background: transparent;
  color: var(--chat-text-secondary, #6b7280);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.attachment-remove:hover {
  background: color-mix(
    in srgb,
    var(--el-color-danger, #f56c6c) 16%,
    transparent
  );
  color: var(--el-color-danger, #f56c6c);
}

.attachment-remove :deep(.el-icon) {
  font-size: 13px;
}

.attachment-enter-active,
.attachment-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.attachment-enter-from,
.attachment-leave-to {
  opacity: 0;
  transform: translateY(4px);
}

@media (max-width: 640px) {
  .attachment-chip {
    max-width: 150px;
  }

  .attachment-size {
    display: none;
  }
}
</style>
