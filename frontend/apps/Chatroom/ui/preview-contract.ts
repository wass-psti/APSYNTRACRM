import type { ChatroomMedia, ChatroomMediaKind } from "./media-contract.ts";

const imageFormats: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
};
const documentFormats: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
};
const officeExtensions = new Set([
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "rtf",
  "odt",
  "ods",
  "odp",
]);
const inlineUploadTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export type PreviewFormat =
  | { kind: "image" | "pdf" | "text" | "csv"; mime: string }
  | { kind: "office" | "conversion" | "unsupported" };

function extension(name: string) {
  return name.toLowerCase().split(".").pop() || "";
}

export function attachmentPreviewFormat(
  media: Pick<ChatroomMedia, "name" | "contentType" | "kind">,
): PreviewFormat {
  if (media.kind === "voice") return { kind: "unsupported" };
  const ext = extension(media.name);
  const mime = media.contentType.toLowerCase().split(";")[0].trim();
  const imageMime = Object.hasOwn(imageFormats, ext)
    ? imageFormats[ext]
    : undefined;
  // Existing image messages and generic file uploads share the same viewer.
  const knownImage = Object.values(imageFormats).includes(mime)
    ? mime
    : imageMime;
  if (
    knownImage &&
    (media.kind === "image" ||
      mime.startsWith("image/") ||
      mime === "application/octet-stream" ||
      (mime === "application/x-tiff" && ext === "tiff"))
  )
    return { kind: "image", mime: knownImage };
  if (
    mime === "application/pdf" ||
    (ext === "pdf" && mime === "application/octet-stream")
  )
    return { kind: "pdf", mime: documentFormats.pdf };
  if (
    mime === "text/csv" ||
    (ext === "csv" &&
      [
        "text/plain",
        "application/octet-stream",
        "application/vnd.ms-excel",
      ].includes(mime))
  )
    return { kind: "csv", mime: documentFormats.csv };
  if (ext === "rtf" && mime === "text/plain")
    return { kind: "conversion" };
  if (
    mime === "text/plain" ||
    (ext === "txt" && mime === "application/octet-stream")
  )
    return { kind: "text", mime: documentFormats.txt };
  if (["docx", "xlsx", "pptx", "odt", "ods", "odp"].includes(ext))
    return { kind: "office" };
  if (officeExtensions.has(ext)) return { kind: "conversion" };
  return { kind: "unsupported" };
}

// Keep the certified server image MIME allowlist unchanged. Additional image
// types are stored as ordinary attachments and rendered locally as images.
export function selectedImageKind(
  file: Pick<File, "name" | "type">,
): ChatroomMediaKind {
  if (inlineUploadTypes.has(file.type.toLowerCase())) return "image";
  if (
    Object.hasOwn(imageFormats, extension(file.name)) &&
    (!file.type ||
      file.type.startsWith("image/") ||
      file.type === "application/octet-stream")
  )
    return "file";
  throw new Error("Choose a supported image file.");
}

export const PREVIEW_TEXT_LIMIT = 1024 * 1024;
export const PREVIEW_ZOOM_LEVELS = [
  50, 75, 100, 125, 150, 200, 300, 400,
] as const;
export type PreviewZoom = (typeof PREVIEW_ZOOM_LEVELS)[number];

export async function readPreviewText(blob: Blob) {
  const bytes = new Uint8Array(
    await blob.slice(0, PREVIEW_TEXT_LIMIT).arrayBuffer(),
  );
  const truncated = blob.size > PREVIEW_TEXT_LIMIT;
  const encoding =
    bytes[0] === 255 && bytes[1] === 254
      ? "utf-16le"
      : bytes[0] === 254 && bytes[1] === 255
        ? "utf-16be"
        : "utf-8";
  const decoder = new TextDecoder(encoding, { fatal: true });
  // Ignore only a trailing incomplete character when intentionally truncating.
  const text = decoder.decode(bytes, { stream: truncated });
  if (text.includes("\0"))
    throw new Error("The attachment is not readable text.");
  return { text, truncated };
}

export async function isPdfDocument(blob: Blob) {
  const prefix = await blob.slice(0, 1024).text();
  return /^%PDF-\d\.\d(?:\r|\n|$)/.test(prefix);
}

export function parsePreviewCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  let truncated = false;
  function endCell() {
    if (row.length < 100) row.push(cell);
    else truncated = true;
    cell = "";
    closed = false;
  }
  function endRow() {
    endCell();
    rows.push(row);
    row = [];
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && quoted && text[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (c === '"' && quoted) {
      quoted = false;
      closed = true;
    } else if (c === '"' && !cell && !closed) quoted = true;
    else if (c === '"' && !quoted) throw new Error("Invalid CSV quoting.");
    else if (!quoted && c === ",") endCell();
    else if (!quoted && (c === "\r" || c === "\n")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRow();
      if (rows.length === 1000) {
        truncated ||= i + 1 < text.length;
        return { rows, truncated };
      }
    } else {
      if (closed) throw new Error("Invalid CSV field.");
      cell += c;
    }
  }
  if (quoted) throw new Error("Incomplete CSV quoted field.");
  if (row.length || cell || closed) endRow();
  return { rows, truncated };
}
