import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import type { ChatroomContact } from "./directory-service.ts";
import {
  openChatroomDirect,
  parseChatroomSendResult,
  type ChatroomConversation,
  type ChatroomMessage,
} from "./messaging-service.ts";
import {
  downloadChatroomMedia,
  uploadChatroomForwardMedia,
  discardChatroomMedia,
} from "./media-service.ts";
import { uuid, type ChatroomApi } from "./protocol.ts";

export interface ForwardTarget {
  key: string;
  id: string;
  kind: "direct" | "group" | "contact";
  name: string;
  detail: string;
}
export function buildForwardTargets(
  conversations: ChatroomConversation[],
  contacts: ChatroomContact[],
  userId: string,
): ForwardTarget[] {
  const directMembers = new Set<string>();
  const contactById = new Map(contacts.map((contact) => [contact.id, contact]));
  const detailFor = (label: string, contact?: ChatroomContact) =>
    [label, contact?.departmentName, contact?.company, contact?.employeeId]
      .filter(Boolean)
      .join(" · ");
  const result: ForwardTarget[] = [];
  for (const conversation of conversations) {
    if (conversation.kind === "direct") {
      const other = conversation.participants.find((p) => p.id !== userId);
      if (!other || directMembers.has(other.id)) continue;
      directMembers.add(other.id);
    }
    result.push({
      key: "conversation:" + conversation.id,
      id: conversation.id,
      kind: conversation.kind,
      name: conversation.displayName,
      detail:
        conversation.kind === "group"
          ? "Group conversation"
          : detailFor(
              "Direct conversation",
              contactById.get(
                conversation.participants.find((p) => p.id !== userId)?.id ??
                  "",
              ),
            ),
    });
  }
  for (const contact of contacts) {
    if (contact.id === userId || directMembers.has(contact.id)) continue;
    directMembers.add(contact.id);
    result.push({
      key: "contact:" + contact.id,
      id: contact.id,
      kind: "contact",
      name: contact.name,
      detail: detailFor("New direct conversation", contact),
    });
  }
  return result;
}

export type ForwardAttempt = {
  clientId: string;
  destinationId?: string;
  uploaded?: boolean;
};
export async function forwardChatroomMessage(
  api: ChatroomApi,
  auth: AuthClientPort,
  workspaceId: string,
  userId: string,
  sourceConversationId: string,
  source: ChatroomMessage,
  target: ForwardTarget,
  attempt: ForwardAttempt,
  readBytes: () => Promise<Blob | null>,
) {
  const ensureSession = () => {
    if (!auth.isSignedIn || auth.userId !== userId)
      throw new Error("CRM session changed.");
  };
  ensureSession();
  if (
    source.deletedAt ||
    source.revision === null ||
    source.forwarded === undefined
  )
    throw new Error("Message is no longer available to forward.");
  // A new direct chat is opened only after the user chooses to forward.
  if (!attempt.destinationId) {
    attempt.destinationId =
      target.kind === "contact"
        ? (await openChatroomDirect(api, workspaceId, target.id)).id
        : uuid(target.id);
  }
  ensureSession();
  const destinationId = attempt.destinationId;
  let uploadedPath: string | null = null;
  if (source.media) {
    const blob = await readBytes();
    if (!blob) throw new Error("Original attachment is unavailable.");
    ensureSession();
    attempt.uploaded = true;
    uploadedPath = await uploadChatroomForwardMedia(
      auth,
      workspaceId,
      destinationId,
      attempt.clientId,
      source.media,
      blob,
    );
  }
  ensureSession();
  const result = parseChatroomSendResult(
    await api.rpc("chatroom_forward_message_v1", {
      p_workspace_id: uuid(workspaceId),
      p_source_conversation_id: uuid(sourceConversationId),
      p_source_message_id: uuid(source.id),
      p_source_revision: source.revision,
      p_conversation_id: uuid(destinationId),
      p_client_message_id: uuid(attempt.clientId),
    }),
  );
  ensureSession();
  const message = result.message;
  if (
    message.senderId !== userId ||
    (!message.deletedAt &&
      (message.forwarded !== true ||
        (!result.replayed && message.body !== source.body) ||
        (message.mentions?.length ?? 0) > 0 ||
        message.reply ||
        (source.media
          ? !message.media ||
            message.media.objectPath !== uploadedPath ||
            message.media.kind !== source.media.kind ||
            message.media.name !== source.media.name ||
            message.media.contentType !== source.media.contentType ||
            message.media.sizeBytes !== source.media.sizeBytes
          : message.media !== null)))
  )
    throw new Error("Forward confirmation did not match the chosen message.");
  attempt.uploaded = false;
  return { ...result, destinationId };
}

export function makeForwardMediaReader(
  auth: AuthClientPort,
  workspaceId: string,
  conversationId: string,
  message: ChatroomMessage,
) {
  let bytes: Promise<Blob> | null = null;
  return () => {
    if (!message.media) return Promise.resolve(null);
    if (!bytes)
      bytes = downloadChatroomMedia(
        auth,
        message.media,
        workspaceId,
        conversationId,
        message.senderId,
      ).catch((error) => {
        bytes = null;
        throw error;
      });
    return bytes;
  };
}

export async function discardForwardAttempt(
  auth: AuthClientPort,
  workspaceId: string,
  userId: string,
  attempt: ForwardAttempt,
) {
  if (
    !attempt.uploaded ||
    !attempt.destinationId ||
    !auth.isSignedIn ||
    auth.userId !== userId
  )
    return;
  // Registered objects cannot be discarded by the existing storage policy.
  await discardChatroomMedia(
    auth,
    workspaceId,
    attempt.destinationId,
    attempt.clientId,
  ).catch(() => undefined);
}
