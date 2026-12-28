import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../../../config.js";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import { uuid, type ChatroomApi } from "./protocol.ts";
import {
  parseMentionOccurrences,
  type MentionOccurrence,
} from "./mention-contract.ts";
import { parseChatroomSendResult } from "./messaging-service.ts";
import {
  assertMediaScope,
  mediaObjectPath,
  validateMediaDraft,
  type ChatroomMedia,
  type MediaDraft,
} from "./media-contract.ts";

import {
  assertGroupAvatarScope,
  type GroupAvatar,
} from "./group-identity-contract.ts";

const BUCKET = "chatroom-media";

async function signedTransfer(
  auth: AuthClientPort,
  path: string,
  method: "GET" | "POST" | "DELETE",
  body?: Blob,
  mime?: string,
) {
  const actor = auth.userId;
  if (!actor || !auth.isSignedIn)
    throw new Error("Sign in to use Chatroom media.");
  const token = await auth.token();
  if (auth.userId !== actor || !auth.isSignedIn)
    throw new Error("CRM session changed.");
  const url =
    SUPABASE_URL +
    "/storage/v1/object/" +
    (method === "GET" ? "authenticated/" : "") +
    BUCKET +
    "/" +
    path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(url, {
    method,
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + token,
      ...(mime ? { "Content-Type": mime, "x-upsert": "false" } : {}),
    },
    ...(body ? { body } : {}),
  });
  if (auth.userId !== actor || !auth.isSignedIn)
    throw new Error("CRM session changed.");
  if (!response.ok)
    throw new Error("Chatroom file transfer failed (" + response.status + ").");
  return response;
}

export async function sameBytes(left: Blob, right: Blob) {
  if (left.size !== right.size) return false;
  const [a, b] = await Promise.all([left.arrayBuffer(), right.arrayBuffer()]);
  const aa = new Uint8Array(a),
    bb = new Uint8Array(b);
  return aa.every((byte, index) => byte === bb[index]);
}

async function uploadImmutableChatroomObject(
  auth: AuthClientPort,
  path: string,
  blob: Blob,
  contentType: string,
) {
  const actor = auth.userId;
  if (!actor) throw new Error("Sign in to send media.");
  try {
    await signedTransfer(auth, path, "POST", blob, contentType);
  } catch (error) {
    // A response may be lost after upload. Reuse only the identical bytes.
    if (auth.userId !== actor) throw error;
    let existing: Blob;
    try {
      existing = await (await signedTransfer(auth, path, "GET")).blob();
    } catch {
      throw error;
    }
    if (!(await sameBytes(blob, existing)))
      throw new Error("Attachment retry does not match the original file.");
  }
}

export async function uploadChatroomForwardMedia(
  auth: AuthClientPort,
  workspaceId: string,
  conversationId: string,
  clientId: string,
  media: ChatroomMedia,
  blob: Blob,
) {
  const actor = auth.userId;
  if (
    !actor ||
    blob.size !== media.sizeBytes ||
    blob.type !== media.contentType
  )
    throw new Error("Forward attachment bytes do not match saved metadata.");
  const path = mediaObjectPath(workspaceId, conversationId, actor, clientId);
  await uploadImmutableChatroomObject(auth, path, blob, media.contentType);
  if (!auth.isSignedIn || auth.userId !== actor)
    throw new Error("CRM session changed.");
  return path;
}

export async function sendChatroomMedia(
  api: ChatroomApi,
  auth: AuthClientPort,
  workspaceId: string,
  conversationId: string,
  clientId: string,
  draft: MediaDraft,
  caption: string,
  mentions: MentionOccurrence[] = [],
  replyToMessageId: string | null = null,
) {
  const sourceId = replyToMessageId === null ? null : uuid(replyToMessageId);
  const selected = parseMentionOccurrences(caption, mentions);
  const meta = validateMediaDraft(draft);
  const actor = auth.userId;
  if (!actor) throw new Error("Sign in to send media.");
  const path = mediaObjectPath(workspaceId, conversationId, actor, clientId);
  await uploadImmutableChatroomObject(auth, path, draft.file, meta.contentType);
  if (auth.userId !== actor || !auth.isSignedIn)
    throw new Error("CRM session changed.");
  const result = parseChatroomSendResult(
    await api.rpc(
      sourceId
        ? "chatroom_send_media_v3"
        : selected.length
          ? "chatroom_send_media_v2"
          : "chatroom_send_media_v1",
      {
        p_workspace_id: workspaceId,
        p_conversation_id: conversationId,
        p_client_message_id: clientId,
        p_body: caption,
        p_kind: meta.kind,
        p_file_name: meta.name,
        p_content_type: meta.contentType,
        p_size_bytes: meta.sizeBytes,
        ...(selected.length || sourceId ? { p_mentions: selected } : {}),
        ...(sourceId ? { p_reply_to_message_id: sourceId } : {}),
      },
    ),
    sourceId,
  );
  if (
    !result.message.deletedAt &&
    (result.message.media?.objectPath !== path ||
      result.message.media?.kind !== meta.kind ||
      result.message.media?.name !== meta.name ||
      result.message.media?.contentType !== meta.contentType ||
      result.message.media?.sizeBytes !== meta.sizeBytes)
  )
    throw new Error("Media send confirmation did not match the upload.");
  return result;
}

export async function downloadChatroomMedia(
  auth: AuthClientPort,
  media: ChatroomMedia,
  workspaceId: string,
  conversationId: string,
  senderId: string,
) {
  assertMediaScope(media, workspaceId, conversationId, senderId);
  const actor = auth.userId;
  const response = await signedTransfer(auth, media.objectPath, "GET");
  const bytes = await response.arrayBuffer();
  if (auth.userId !== actor || !auth.isSignedIn)
    throw new Error("CRM session changed.");
  if (bytes.byteLength !== media.sizeBytes)
    throw new Error("Attachment size does not match its saved metadata.");
  return new Blob([bytes], { type: media.contentType });
}

export async function discardChatroomMedia(
  auth: AuthClientPort,
  workspaceId: string,
  conversationId: string,
  clientId: string,
) {
  if (!auth.userId) throw new Error("Sign in to discard media.");
  await signedTransfer(
    auth,
    mediaObjectPath(workspaceId, conversationId, auth.userId, clientId),
    "DELETE",
  );
}

/** Group identity shares immutable authenticated transfers but uses a distinct five-part path. */
export async function uploadChatroomAvatar(
  auth: AuthClientPort,
  path: string,
  file: File,
  mime: string,
) {
  await uploadImmutableChatroomObject(auth, path, file, mime);
}

export async function discardChatroomAvatar(
  auth: AuthClientPort,
  path: string,
) {
  await signedTransfer(auth, path, "DELETE");
}

export async function downloadChatroomAvatar(
  auth: AuthClientPort,
  avatar: GroupAvatar,
  workspace: string,
  conversation: string,
) {
  assertGroupAvatarScope(avatar, workspace, conversation);
  const actor = auth.userId;
  const response = await signedTransfer(auth, avatar.objectPath, "GET");
  const bytes = await response.arrayBuffer();
  if (auth.userId !== actor || !auth.isSignedIn)
    throw new Error("CRM session changed.");
  if (bytes.byteLength !== avatar.sizeBytes)
    throw new Error("Group avatar size does not match its saved metadata.");
  return new Blob([bytes], { type: avatar.contentType });
}
