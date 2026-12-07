import {
  count,
  flag,
  items,
  optionalText,
  record,
  scope,
  text,
  timestamp,
  unique,
  uuid,
  type ChatroomApi,
} from "./protocol.ts";

export interface ChatroomRealtimePort {
  subscribePrivateTopic(
    topic: string,
    onEvent: (payload: unknown) => void,
    scope: { userId: string; workspaceId: string },
  ): () => void;
}
export interface ChatroomParticipant {
  id: string;
  name: string;
  lastReadSequence: number;
  lastDeliveredSequence: number;
}
export interface ChatroomMessage {
  id: string;
  sequence: number;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  recipientCount: number;
  deliveredCount: number;
  readCount: number;
}
export interface ChatroomConversation {
  id: string;
  kind: "direct" | "group";
  title: string | null;
  displayName: string;
  participants: ChatroomParticipant[];
  lastMessage: ChatroomMessage | null;
  lastMessageAt: string | null;
  unreadCount: number;
  createdAt: string;
}
function participant(value: unknown): ChatroomParticipant {
  const row = record(value);
  const delivered = count(row.lastDeliveredSequence);
  const read = count(row.lastReadSequence);
  if (read > delivered) throw new Error("Inconsistent Chatroom receipt.");
  return {
    id: uuid(row.id),
    name: text(row.name),
    lastReadSequence: read,
    lastDeliveredSequence: delivered,
  };
}
function message(value: unknown): ChatroomMessage {
  const row = record(value);
  const recipientCount = count(row.recipientCount);
  const deliveredCount = count(row.deliveredCount);
  const readCount = count(row.readCount);
  const sequence = count(row.sequence);
  if (
    !sequence ||
    readCount > deliveredCount ||
    deliveredCount > recipientCount
  )
    throw new Error("Inconsistent Chatroom message receipt or sequence.");
  return {
    id: uuid(row.id),
    sequence,
    senderId: uuid(row.senderId),
    senderName: text(row.senderName),
    body: text(row.body),
    createdAt: timestamp(row.createdAt),
    recipientCount,
    deliveredCount,
    readCount,
  };
}
function conversation(value: unknown): ChatroomConversation {
  const row = record(value);
  if (row.kind !== "direct" && row.kind !== "group")
    throw new Error("Invalid Chatroom conversation kind.");
  const participants = unique(items(row.participants).map(participant));
  if (
    (row.kind === "direct" && participants.length !== 2) ||
    (row.kind === "group" && participants.length < 3)
  )
    throw new Error("Invalid Chatroom participants.");
  return {
    id: uuid(row.id),
    kind: row.kind,
    title: optionalText(row.title),
    displayName: text(row.displayName),
    participants,
    lastMessage: row.lastMessage == null ? null : message(row.lastMessage),
    lastMessageAt:
      row.lastMessageAt == null ? null : timestamp(row.lastMessageAt),
    unreadCount: count(row.unreadCount),
    createdAt: timestamp(row.createdAt),
  };
}
export async function loadChatroomConversations(
  api: ChatroomApi,
  workspaceId: string,
) {
  const result = scope(
    await api.rpc("chatroom_list_conversations_v1", {
      p_workspace_id: uuid(workspaceId),
    }),
    workspaceId,
  );
  return unique(items(result.conversations).map(conversation));
}
export async function loadChatroomMessages(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  beforeSequence: number | null = null,
  limit = 50,
) {
  const result = scope(
    await api.rpc("chatroom_list_messages_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_before_sequence: beforeSequence,
      p_limit: limit,
    }),
    workspaceId,
  );
  if (result.conversationId !== conversationId)
    throw new Error("Chatroom thread mismatch.");
  const messages = unique(items(result.messages).map(message));
  for (let index = 1; index < messages.length; index++) {
    if (messages[index].sequence !== messages[index - 1].sequence + 1)
      throw new Error("Invalid Chatroom message ordering.");
  }
  return { messages, hasMore: flag(result.hasMore) };
}
export async function openChatroomDirect(
  api: ChatroomApi,
  workspaceId: string,
  otherUserId: string,
) {
  const result = record(
    await api.rpc("chatroom_open_direct_v1", {
      p_workspace_id: uuid(workspaceId),
      p_other_user_id: uuid(otherUserId),
    }),
  );
  if (result.kind !== "direct") throw new Error("Invalid direct conversation.");
  return { id: uuid(result.id), created: flag(result.created) };
}
export async function createChatroomGroup(
  api: ChatroomApi,
  workspaceId: string,
  title: string,
  participantIds: string[],
) {
  const result = record(
    await api.rpc("chatroom_create_group_v1", {
      p_workspace_id: uuid(workspaceId),
      p_title: title,
      p_participant_ids: participantIds.map(uuid),
    }),
  );
  if (result.kind !== "group") throw new Error("Invalid group conversation.");
  return { id: uuid(result.id), title: text(result.title) };
}
export async function sendChatroomMessage(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  clientMessageId: string,
  body: string,
) {
  const result = record(
    await api.rpc("chatroom_send_message_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_client_message_id: uuid(clientMessageId),
      p_body: body,
    }),
  );
  return { message: message(result.message), replayed: flag(result.replayed) };
}
async function receipt(
  api: ChatroomApi,
  operation: "delivered" | "read",
  workspaceId: string,
  conversationId: string,
  sequence: number,
) {
  const result = record(
    await api.rpc("chatroom_mark_" + operation + "_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_sequence: count(sequence),
    }),
  );
  if (result.conversationId !== conversationId)
    throw new Error("Chatroom receipt thread mismatch.");
  const delivered = count(result.lastDeliveredSequence);
  const read = count(result.lastReadSequence);
  if (read > delivered || (operation === "read" ? read : delivered) < sequence)
    throw new Error("Invalid Chatroom receipt.");
  return operation === "read" ? read : delivered;
}
export function markChatroomDelivered(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  sequence: number,
) {
  return receipt(api, "delivered", workspaceId, conversationId, sequence);
}
export function markChatroomRead(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  sequence: number,
) {
  return receipt(api, "read", workspaceId, conversationId, sequence);
}
