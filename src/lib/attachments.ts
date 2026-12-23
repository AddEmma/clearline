export const MAX_ATTACHMENTS_PER_REQUEST = 3;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".pdf",
  ".xlsx",
  ".xls",
  ".csv",
  ".docx",
  ".doc",
  ".txt",
]);

export const ATTACHMENT_ACCEPT_ATTR =
  ".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.xls,.csv,.docx,.doc,.txt";

export const INLINE_SAFE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const EXTENSION_MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".csv": "text/csv",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".txt": "text/plain",
};

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx < 0) return "";
  return fileName.slice(idx).toLowerCase();
}

export function sanitizeFileName(raw: string): string {
  const base = raw.replace(/^.*[\\/]/, "").trim();
  const ext = getFileExtension(base);
  const stem = (ext ? base.slice(0, -ext.length) : base)
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${stem || "attachment"}${ext}`;
}

export function isAllowedAttachment(
  fileName: string,
  mimeType: string
): boolean {
  const ext = getFileExtension(fileName);
  if (!ALLOWED_EXTENSIONS.has(ext)) return false;
  const normalizedMime = (mimeType || "").toLowerCase();
  if (
    normalizedMime.includes("html") ||
    normalizedMime.includes("svg") ||
    normalizedMime.includes("javascript")
  ) {
    return false;
  }
  return true;
}

export function resolveSafeMimeType(
  fileName: string,
  reportedMime: string
): string {
  const ext = getFileExtension(fileName);
  if (EXTENSION_MIME_MAP[ext]) return EXTENSION_MIME_MAP[ext];
  const lower = (reportedMime || "").toLowerCase();
  if (INLINE_SAFE_MIME_TYPES.has(lower)) return lower;
  return "application/octet-stream";
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
