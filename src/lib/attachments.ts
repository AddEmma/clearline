export const MAX_ATTACHMENTS_PER_REQUEST = 3;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DEMO_UPLOADS_BYTES = 50 * 1024 * 1024; // 50 MB total cap for Demo sandbox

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

function startsWithBytes(buffer: Buffer, bytes: number[], offset = 0): boolean {
  if (buffer.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buffer[offset + i] !== bytes[i]) return false;
  }
  return true;
}

export function matchesExpectedMagicBytes(
  fileName: string,
  buffer: Buffer
): boolean {
  const ext = getFileExtension(fileName);
  switch (ext) {
    case ".png":
      return startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case ".jpg":
    case ".jpeg":
      return startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
    case ".webp":
      return (
        startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46], 0) &&
        startsWithBytes(buffer, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case ".pdf":
      return startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case ".xlsx":
    case ".docx":
      return (
        startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08])
      );
    case ".xls":
    case ".doc":
      return (
        startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04])
      );
    case ".txt":
    case ".csv": {
      const sample = buffer.subarray(0, 4096);
      if (sample.includes(0x00)) return false;
      const head = sample.toString("utf8").trimStart().toLowerCase();
      if (
        head.startsWith("<!doctype html") ||
        head.startsWith("<html") ||
        head.startsWith("<script") ||
        head.startsWith("<svg")
      ) {
        return false;
      }
      return true;
    }
    default:
      return false;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
