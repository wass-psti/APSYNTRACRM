import { count, record, text, uuid } from "./protocol.ts";

export const CHATROOM_MEDIA_MAX_BYTES = 20 * 1024 * 1024;
export type ChatroomMediaKind = "file" | "image" | "voice";
const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
];
const VOICE_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/mpeg",
  "audio/wav",
  "audio/aac",
];

export interface ChatroomMedia {
  kind: ChatroomMediaKind;
  name: string;
  contentType: string;
  sizeBytes: number;
  objectPath: string;
}
export interface MediaDraft {
  file: File;
  kind: ChatroomMediaKind;
}

export function mediaKind(value: unknown): ChatroomMediaKind {
  if (value === "file" || value === "image" || value === "voice") return value;
  throw new Error("Invalid Chatroom media kind.");
}

function fileName(value: unknown): string {
  const name = text(value);
  if (
    name.length > 250 ||
    name === "." ||
    name === ".." ||
    /[\\/\x00-\x1f\x7f]/.test(name)
  )
    throw new Error("Invalid attachment filename.");
  return name;
}

function contentType(value: unknown, kind: ChatroomMediaKind): string {
  const mime = text(value).split(";")[0].trim().toLowerCase();
  if (mime.length > 200 || !/^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(mime))
    throw new Error("Invalid attachment type.");
  if (kind === "image" && !IMAGE_TYPES.includes(mime))
    throw new Error("Choose a JPEG, PNG, WebP, GIF or AVIF image.");
  if (kind === "voice" && !VOICE_TYPES.includes(mime))
    throw new Error("This audio format is not supported.");
  return mime;
}

function sizeBytes(value: unknown): number {
  const size = count(value);
  if (size < 1 || size > CHATROOM_MEDIA_MAX_BYTES)
    throw new Error("Choose a nonempty file of at most 20 MiB.");
  return size;
}

export function validateMediaDraft(draft: MediaDraft) {
  const kind = mediaKind(draft.kind);
  return {
    kind,
    name: fileName(draft.file.name),
    contentType: contentType(
      draft.file.type || "application/octet-stream",
      kind,
    ),
    sizeBytes: sizeBytes(draft.file.size),
  };
}

export function mediaObjectPath(
  workspaceId: string,
  conversationId: string,
  senderId: string,
  clientId: string,
) {
  return [workspaceId, conversationId, senderId, clientId]
    .map((id) => uuid(id).toLowerCase())
    .join("/");
}

export function parseChatroomMedia(value: unknown): ChatroomMedia | null {
  if (value == null) return null;
  const row = record(value);
  const kind = mediaKind(row.kind);
  const path = text(row.objectPath);
  const parts = path.split("/");
  if (
    parts.length !== 4 ||
    mediaObjectPath(parts[0], parts[1], parts[2], parts[3]) !== path
  )
    throw new Error("Invalid Chatroom media path.");
  return {
    kind,
    name: fileName(row.name),
    contentType: contentType(row.contentType, kind),
    sizeBytes: sizeBytes(row.sizeBytes),
    objectPath: path,
  };
}

export function assertMediaScope(
  media: ChatroomMedia,
  workspaceId: string,
  conversationId: string,
  senderId: string,
) {
  if (
    media.objectPath.split("/").slice(0, 3).join("/") !==
    [workspaceId, conversationId, senderId]
      .map((id) => uuid(id).toLowerCase())
      .join("/")
  )
    throw new Error("Chatroom media belongs to another message scope.");
}
