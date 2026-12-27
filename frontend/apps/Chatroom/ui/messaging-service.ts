import { parsePollState, type PollState } from "./poll-contract.ts";
import {
  parsePreferences,
  type ConversationPreferences,
} from "./conversation-preferences.ts";
import {
  parseMentionOccurrences,
  type MentionOccurrence,
} from "./mention-contract.ts";
import {
  assertMediaScope,
  parseChatroomMedia,
  type ChatroomMedia,
} from "./media-contract.ts";
import { parseReactionState, type ReactionState } from "./reaction-contract.ts";
import { parseChatroomReply, type ChatroomReply } from "./reply-contract.ts";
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

import {
  assertGroupAvatarScope,
  parseGroupIdentity,
  type GroupIdentity,
} from "./group-identity-contract.ts";

export interface ChatroomRealtimePort {
  subscribePrivateTopic(
    topic: string,
    onEvent: (payload: unknown) => void,
    scope: { userId: string; workspaceId: string; onReconnect?: () => void },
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
  mentions?: MentionOccurrence[];
  media: ChatroomMedia | null;
  // Undefined identifies an older backend which has not activated replies.
  reply?: ChatroomReply | null;
  reactionState?: ReactionState;
  // Undefined indicates an older server without forwarding support.
  forwarded?: boolean;
  poll?: PollState;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  revision: number | null;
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
  managementVersion: number;
  canManageMembers: boolean;
  batchAddSupported: boolean;
  mediaSupported: boolean;
  lastSequence: number;
  // Undefined means the backend has not activated personal archives.
  archived?: boolean;
  archiveVersion?: number;
  preferences?: ConversationPreferences;
  discoverySupported?: boolean;
  groupIdentity?: GroupIdentity;
  pollSupported?: boolean;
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
  const revision = row.revision == null ? null : count(row.revision);
  const editedAt = row.editedAt == null ? null : timestamp(row.editedAt);
  const deletedAt = row.deletedAt == null ? null : timestamp(row.deletedAt);
  if ((editedAt || deletedAt) && (revision == null || revision === 0))
    throw new Error("Invalid Chatroom message revision.");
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
    body: deletedAt ? "Message deleted" : text(row.body),
    ...(row.mentions !== undefined
      ? {
          mentions: deletedAt
            ? []
            : parseMentionOccurrences(text(row.body), row.mentions),
        }
      : {}),
    media: deletedAt ? null : parseChatroomMedia(row.media),
    ...(row.reply !== undefined
      ? {
          reply: deletedAt
            ? null
            : parseChatroomReply(row.reply, uuid(row.id), sequence),
        }
      : {}),

    ...(row.reactionState !== undefined
      ? { reactionState: parseReactionState(row.reactionState) }
      : {}),
    ...(row.forwarded !== undefined ? { forwarded: flag(row.forwarded) } : {}),
    ...(row.poll != null && !deletedAt
      ? { poll: parsePollState(row.poll) }
      : {}),
    createdAt: timestamp(row.createdAt),
    editedAt,
    deletedAt,
    revision,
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
  const managementVersion = row.managementVersion === 1 ? 1 : 0;
  const lastMessage = row.lastMessage == null ? null : message(row.lastMessage);
  const groupIdentity = parseGroupIdentity(row);
  if (groupIdentity && row.kind !== "group")
    throw new Error("Invalid direct group identity.");
  if (
    (row.kind === "direct" && participants.length !== 2) ||
    (row.kind === "group" && participants.length < (managementVersion ? 2 : 3))
  )
    throw new Error("Invalid Chatroom participants.");
  return {
    id: uuid(row.id),
    kind: row.kind,
    title: optionalText(row.title),
    displayName: text(row.displayName),
    participants,
    lastMessage,
    managementVersion,
    canManageMembers:
      managementVersion === 1 &&
      row.kind === "group" &&
      row.canManageMembers === true,
    mediaSupported: row.mediaSupported === true,
    batchAddSupported:
      managementVersion === 1 &&
      row.kind === "group" &&
      row.batchAddSupported === true,
    lastSequence: managementVersion
      ? count(row.lastSequence)
      : (lastMessage?.sequence ?? 0),
    lastMessageAt:
      row.lastMessageAt == null ? null : timestamp(row.lastMessageAt),
    ...(row.archived !== undefined
      ? {
          archived: flag(row.archived),
          archiveVersion: count(row.archiveVersion),
        }
      : {}),
    ...(row.preferenceVersion !== undefined
      ? { preferences: parsePreferences(row) }
      : {}),
    ...(row.discoverySupported === true ? { discoverySupported: true } : {}),
    ...(groupIdentity ? { groupIdentity } : {}),
    ...(row.pollSupported === true && row.kind === "group"
      ? { pollSupported: true }
      : {}),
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
  const conversations = unique(items(result.conversations).map(conversation));
  for (const c of conversations) {
    if (c.groupIdentity?.avatar)
      assertGroupAvatarScope(c.groupIdentity.avatar, workspaceId, c.id);
    if (c.lastMessage?.media)
      assertMediaScope(
        c.lastMessage.media,
        workspaceId,
        c.id,
        c.lastMessage.senderId,
      );
  }
  return conversations;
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
  for (const m of messages)
    if (m.media)
      assertMediaScope(m.media, workspaceId, conversationId, m.senderId);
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
  mentions: MentionOccurrence[] = [],
  replyToMessageId: string | null = null,
) {
  const sourceId = replyToMessageId === null ? null : uuid(replyToMessageId);
  const result = record(
    await api.rpc(
      sourceId
        ? "chatroom_send_message_v3"
        : mentions.length
          ? "chatroom_send_message_v2"
          : "chatroom_send_message_v1",
      {
        p_workspace_id: uuid(workspaceId),
        p_conversation_id: uuid(conversationId),
        p_client_message_id: uuid(clientMessageId),
        p_body: body,
        ...(mentions.length || sourceId
          ? { p_mentions: parseMentionOccurrences(body, mentions) }
          : {}),
        ...(sourceId ? { p_reply_to_message_id: sourceId } : {}),
      },
    ),
  );
  return parseChatroomSendResult(result, sourceId);
}

export function parseChatroomSendResult(
  value: unknown,
  replyToMessageId: string | null = null,
) {
  const result = record(value);
  const saved = message(result.message);
  if (
    replyToMessageId &&
    (uuid(result.replyToMessageId) !== replyToMessageId ||
      (!saved.deletedAt &&
        (!saved.reply ||
          (saved.reply.status !== "unavailable" &&
            saved.reply.messageId !== replyToMessageId))))
  )
    throw new Error(
      "Reply send confirmation did not match the original message.",
    );
  return { message: saved, replayed: flag(result.replayed) };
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

/** Refresh the complete visible window, including older pages already loaded by the user. */
export async function loadChatroomMessageWindow(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  minimumCount = 50,
  oldestLoadedSequence: number | null = null,
) {
  let page = await loadChatroomMessages(api, workspaceId, conversationId);
  let messages = page.messages;
  while (
    page.hasMore &&
    (messages.length < minimumCount ||
      (oldestLoadedSequence !== null &&
        messages[0]?.sequence > oldestLoadedSequence))
  ) {
    if (!messages.length) throw new Error("Invalid Chatroom pagination.");
    page = await loadChatroomMessages(
      api,
      workspaceId,
      conversationId,
      messages[0].sequence,
    );
    if (
      !page.messages.length ||
      page.messages[page.messages.length - 1].sequence + 1 !==
        messages[0].sequence
    )
      throw new Error("Invalid Chatroom page boundary.");
    messages = [...page.messages, ...messages];
  }
  return { messages: unique(messages), hasMore: page.hasMore };
}
async function managementResponse(
  api: ChatroomApi,
  name: string,
  workspaceId: string,
  conversationId: string,
  args: Record<string, unknown> = {},
) {
  const result = scope(
    await api.rpc(name, {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      ...args,
    }),
    workspaceId,
  );
  if (result.conversationId !== conversationId)
    throw new Error("Chatroom management thread mismatch.");
  return result;
}
export async function editChatroomMessage(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  messageId: string,
  expectedRevision: number,
  body: string,
  mentions?: MentionOccurrence[],
) {
  const ranges =
    mentions === undefined
      ? undefined
      : parseMentionOccurrences(body, mentions);
  const result = await managementResponse(
    api,
    ranges === undefined
      ? "chatroom_edit_message_v1"
      : "chatroom_edit_message_v2",
    workspaceId,
    conversationId,
    {
      p_message_id: uuid(messageId),
      p_expected_revision: count(expectedRevision),
      p_body: body,
      ...(ranges === undefined ? {} : { p_mentions: ranges }),
    },
  );
  const updated = message(result.message);
  if (
    updated.id !== messageId ||
    updated.revision == null ||
    updated.revision < expectedRevision ||
    updated.deletedAt ||
    (ranges !== undefined &&
      JSON.stringify(updated.mentions) !== JSON.stringify(ranges))
  )
    throw new Error("Invalid Chatroom edit confirmation.");
  return updated;
}
export async function deleteChatroomMessage(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  messageId: string,
  expectedRevision: number,
) {
  const result = await managementResponse(
    api,
    "chatroom_delete_message_v1",
    workspaceId,
    conversationId,
    {
      p_message_id: uuid(messageId),
      p_expected_revision: count(expectedRevision),
    },
  );
  const updated = message(result.message);
  if (
    updated.id !== messageId ||
    updated.revision == null ||
    updated.revision <= expectedRevision ||
    !updated.deletedAt
  )
    throw new Error("Invalid Chatroom deletion confirmation.");
  return updated;
}
export async function deleteChatroomConversation(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  expectedSequence: number,
) {
  const result = await managementResponse(
    api,
    "chatroom_delete_conversation_v1",
    workspaceId,
    conversationId,
    { p_expected_sequence: count(expectedSequence) },
  );
  if (!flag(result.deleted))
    throw new Error("Conversation deletion was not confirmed.");
}
export async function changeChatroomGroupMember(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  participantId: string,
  add: boolean,
) {
  const result = await managementResponse(
    api,
    "chatroom_change_group_member_v1",
    workspaceId,
    conversationId,
    {
      p_user_id: uuid(participantId),
      p_add: add,
    },
  );
  if (result.participantId !== participantId)
    throw new Error("Chatroom participant mismatch.");
  return flag(result.changed);
}

export async function addChatroomGroupMembers(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  participantIds: string[],
) {
  const requested = [...new Set(participantIds.map(uuid))];
  if (!requested.length) throw new Error("Select at least one participant.");
  const result = await managementResponse(
    api,
    "chatroom_add_group_members_v1",
    workspaceId,
    conversationId,
    { p_user_ids: requested },
  );
  const addedParticipantIds = items(result.addedParticipantIds).map(uuid);
  const alreadyMemberIds = items(result.alreadyMemberIds).map(uuid);
  const confirmed = [...addedParticipantIds, ...alreadyMemberIds];
  if (
    confirmed.length !== requested.length ||
    new Set(confirmed).size !== requested.length ||
    requested.some((id) => !confirmed.includes(id))
  )
    throw new Error("Invalid Chatroom batch membership confirmation.");
  return { addedParticipantIds, alreadyMemberIds };
}

/** Positive signed capability detection; legacy or unavailable servers stay off. */
export async function supportsChatroomMentions(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
) {
  try {
    const result = scope(
      await api.rpc("chatroom_list_mentions_v1", {
        p_workspace_id: uuid(workspaceId),
        p_conversation_id: uuid(conversationId),
        p_limit: 1,
      }),
      workspaceId,
    );
    return (
      result.conversationId === conversationId &&
      typeof result.hasMore === "boolean" &&
      Array.isArray(result.mentions)
    );
  } catch {
    return false;
  }
}

export async function setChatroomArchived(
  api: ChatroomApi,
  workspaceId: string,
  conversation: ChatroomConversation,
  archived: boolean,
) {
  if (
    conversation.archived === undefined ||
    conversation.archiveVersion === undefined
  )
    throw new Error("Conversation archiving is unavailable.");
  if (conversation.archived === archived)
    return {
      archived,
      archiveVersion: conversation.archiveVersion,
      changed: false,
    };
  const result = scope(
    await api.rpc("chatroom_set_archived_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversation.id),
      p_archived: archived,
      p_expected_version: conversation.archiveVersion,
      p_expected_sequence: conversation.lastSequence,
    }),
    workspaceId,
  );
  const version = count(result.archiveVersion);
  const changed = flag(result.changed);
  if (
    result.conversationId !== conversation.id ||
    flag(result.archived) !== archived ||
    version < conversation.archiveVersion ||
    (changed && version !== conversation.archiveVersion + 1)
  )
    throw new Error("Invalid Chatroom archive confirmation.");
  return { archived, archiveVersion: version, changed };
}
