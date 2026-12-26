import {
  count,
  flag,
  items,
  record,
  scope,
  uuid,
  type ChatroomApi,
} from "./protocol.ts";
import {
  ownReaction,
  parseReactionState,
  reactionKind,
  type ReactionKind,
} from "./reaction-contract.ts";
import type { ChatroomMessage } from "./messaging-service.ts";

function parseUpdate(value: unknown) {
  const row = record(value);
  const sequence = count(row.sequence);
  if (!sequence) throw new Error("Invalid reaction sequence.");
  return {
    messageId: uuid(row.messageId),
    sequence,
    reactionState: parseReactionState(row.reactionState),
  };
}
export type ReactionUpdate = ReturnType<typeof parseUpdate>;

export async function setChatroomReaction(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  messageId: string,
  userId: string,
  desired: ReactionKind | null,
  expected: ReactionKind | null,
) {
  const result = scope(
    await api.rpc("chatroom_set_reaction_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_message_id: uuid(messageId),
      p_reaction: desired === null ? null : reactionKind(desired),
      p_expected_reaction: expected === null ? null : reactionKind(expected),
    }),
    workspaceId,
  );
  const updated = parseUpdate(result);
  if (
    result.conversationId !== conversationId ||
    updated.messageId !== messageId ||
    ownReaction(updated.reactionState, userId) !== desired
  )
    throw new Error("Reaction confirmation did not match the message.");
  return { ...updated, changed: flag(result.changed) };
}

export async function readChatroomReactions(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  sequences: number[],
) {
  const requested = [...new Set(sequences.map(count))];
  if (!requested.length || requested.length > 200 || requested.includes(0))
    throw new Error("Invalid reaction batch.");
  const result = scope(
    await api.rpc("chatroom_read_reactions_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_sequences: requested,
    }),
    workspaceId,
  );
  const updates = items(result.items).map(parseUpdate);
  if (
    result.conversationId !== conversationId ||
    new Set(updates.map((u) => u.messageId)).size !== updates.length ||
    new Set(updates.map((u) => u.sequence)).size !== updates.length ||
    updates.some((u) => !requested.includes(u.sequence))
  )
    throw new Error("Invalid reaction update batch.");
  return updates;
}

// A response that began before an incoming change cannot revert that change.
export function preserveNewerReactions(
  current: ChatroomMessage | undefined,
  incoming: ChatroomMessage,
) {
  if (
    !incoming.deletedAt &&
    current?.reactionState &&
    incoming.reactionState &&
    current.reactionState.version > incoming.reactionState.version
  )
    return { ...incoming, reactionState: current.reactionState };
  return incoming;
}

export function applyReactionUpdates(
  messages: ChatroomMessage[],
  updates: ReactionUpdate[],
) {
  const byId = new Map(updates.map((update) => [update.messageId, update]));
  let changed = false;
  const next = messages.map((message) => {
    const update = byId.get(message.id);
    if (
      !update ||
      update.sequence !== message.sequence ||
      message.deletedAt ||
      !message.reactionState ||
      update.reactionState.version <= message.reactionState.version
    )
      return message;
    changed = true;
    return { ...message, reactionState: update.reactionState };
  });
  return changed ? next : messages;
}
