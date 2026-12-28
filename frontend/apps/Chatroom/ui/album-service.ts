import {
  count,
  flag,
  items,
  record,
  scope,
  text,
  timestamp,
  unique,
  uuid,
  type ChatroomApi,
} from "./protocol.ts";
import {
  assertMediaScope,
  parseChatroomMedia,
  validateMediaDraft,
  type ChatroomMedia,
  type MediaDraft,
} from "./media-contract.ts";
import type { ChatroomMessage } from "./messaging-service.ts";

export interface AlbumSummary {
  id: string;
  name: string;
  version: number;
  count: number;
  createdAt: string;
}
export interface AlbumItem {
  id: string;
  sequence: number;
  senderId: string;
  createdAt: string;
  media: ChatroomMedia;
}
export interface AlbumDetail {
  album: AlbumSummary;
  items: AlbumItem[];
  hasMore: boolean;
}

const types = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/ogg",
  "video/mpeg",
]);
export function isAlbumMedia(media: ChatroomMedia | null) {
  return (
    !!media &&
    media.kind !== "voice" &&
    (media.kind === "image" || types.has(media.contentType))
  );
}
export function eligibleAlbumMessages(messages: readonly ChatroomMessage[]) {
  return messages
    .filter((message) => !message.deletedAt && isAlbumMedia(message.media))
    .reverse();
}
export function albumFileDraft(file: File): MediaDraft {
  if (!types.has(file.type))
    throw new Error("Choose a supported photo or video.");
  const draft: MediaDraft = {
    file,
    kind: file.type.startsWith("image/") ? "image" : "file",
  };
  validateMediaDraft(draft);
  return draft;
}
function response(value: unknown, workspaceId: string, conversationId: string) {
  const row = scope(value, workspaceId);
  if (row.conversationId !== conversationId)
    throw new Error("Album response belongs to another conversation.");
  return row;
}
function summary(value: unknown): AlbumSummary {
  const row = record(value),
    version = count(row.version),
    name = text(row.name);
  if (!version || name.length > 80) throw new Error("Invalid album summary.");
  return {
    id: uuid(row.id),
    name,
    version,
    count: count(row.count),
    createdAt: timestamp(row.createdAt),
  };
}
function entry(
  value: unknown,
  workspaceId: string,
  conversationId: string,
): AlbumItem {
  const row = record(value),
    media = parseChatroomMedia(row.media),
    senderId = uuid(row.senderId);
  const sequence = count(row.sequence);
  if (!media || !isAlbumMedia(media) || !sequence)
    throw new Error("Invalid album attachment.");
  assertMediaScope(media, workspaceId, conversationId, senderId);
  return {
    id: uuid(row.id),
    sequence,
    senderId,
    createdAt: timestamp(row.createdAt),
    media,
  };
}
export async function listAlbums(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  after: string | null = null,
) {
  const row = response(
    await api.rpc("chatroom_list_albums_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_after_id: after === null ? null : uuid(after),
    }),
    workspaceId,
    conversationId,
  );
  const albums = unique(items(row.albums).map(summary));
  if (albums.length > 30) throw new Error("Invalid album page.");
  return { albums, hasMore: flag(row.hasMore) };
}
export async function getAlbum(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  albumId: string,
  before: number | null = null,
): Promise<AlbumDetail> {
  const row = response(
    await api.rpc("chatroom_get_album_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_album_id: uuid(albumId),
      p_before_sequence: before,
    }),
    workspaceId,
    conversationId,
  );
  const album = summary(row.album);
  const entries = unique(
    items(row.items).map((x) => entry(x, workspaceId, conversationId)),
  );
  if (
    album.id !== albumId ||
    entries.length > 30 ||
    entries.some(
      (x, i) =>
        (before !== null && x.sequence >= before) ||
        (i > 0 && x.sequence >= entries[i - 1].sequence),
    )
  )
    throw new Error("Invalid album detail.");
  return { album, items: entries, hasMore: flag(row.hasMore) };
}
type Action =
  | { kind: "create"; name: string; ids: string[] }
  | { kind: "rename"; name: string; expected: number }
  | { kind: "add" | "remove"; ids: string[]; expected: number };
export async function changeAlbum(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  albumId: string,
  action: Action,
) {
  const row = response(
    await api.rpc("chatroom_change_album_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_album_id: uuid(albumId),
      p_action: action.kind,
      p_name: "name" in action ? action.name.trim() : null,
      p_message_ids:
        "ids" in action ? [...new Set(action.ids.map(uuid))] : null,
      p_expected_version: "expected" in action ? action.expected : null,
    }),
    workspaceId,
    conversationId,
  );
  const album = summary(row.album);
  if (album.id !== albumId)
    throw new Error("Album confirmation did not match.");
  return { album, changed: flag(row.changed) };
}
