/** Optional composer limits shared by the file picker and paste. */
export interface ChatAttachmentOptions {
  /** Comma-separated MIME types, MIME wildcards, or filename extensions. */
  accept?: string;
  /** Maximum size of one file, in bytes. */
  maxFileBytes?: number;
  /** Maximum number of files in the current draft. */
  maxFiles?: number;
}

/** The payload of a composer `send` event. */
export interface ChatSendDetail {
  content: string;
  files?: readonly File[];
}

export type AttachmentRejection =
  | { kind: "type"; name: string }
  | { kind: "size" | "count"; name: string; limit: number };

function validLimit(limit: number | undefined): number | undefined {
  return limit !== undefined && Number.isSafeInteger(limit) && limit >= 0
    ? limit
    : undefined;
}

function matchesAccept(file: File, rules: readonly string[]): boolean {
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith(".")) return name.endsWith(rule);
    if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

export function validateAttachments(
  files: readonly File[],
  options: ChatAttachmentOptions | undefined,
  existingCount = 0,
): { accepted: File[]; rejected: AttachmentRejection[] } {
  const rules = (options?.accept ?? "")
    .toLowerCase()
    .split(",")
    .map((rule) => rule.trim())
    .filter(Boolean);
  const maxFileBytes = validLimit(options?.maxFileBytes);
  const maxFiles = validLimit(options?.maxFiles);
  const accepted: File[] = [];
  const rejected: AttachmentRejection[] = [];

  for (const file of files) {
    if (!matchesAccept(file, rules)) {
      rejected.push({ kind: "type", name: file.name });
    } else if (maxFileBytes !== undefined && file.size > maxFileBytes) {
      rejected.push({ kind: "size", name: file.name, limit: maxFileBytes });
    } else if (
      maxFiles !== undefined &&
      existingCount + accepted.length >= maxFiles
    ) {
      rejected.push({ kind: "count", name: file.name, limit: maxFiles });
    } else {
      accepted.push(file);
    }
  }

  return { accepted, rejected };
}

export function getClipboardFiles(data: DataTransfer): File[] {
  const files = Array.from(data.files);
  if (files.length > 0) return files;
  for (const item of Array.from(data.items)) {
    if (item.kind !== "file") continue;
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  return files;
}
