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
  POLL_BODY_PREFIX,
  ownVote,
  parsePollState,
  pollChoice,
  pollDraft,
} from "./poll-contract.ts";
import {
  parseChatroomSendResult,
  type ChatroomMessage,
} from "./messaging-service.ts";

export async function createChatroomPoll(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  clientMessageId: string,
  question: string,
  options: string[],
) {
  const draft = pollDraft(question, options);
  const result = parseChatroomSendResult(
    await api.rpc("chatroom_create_poll_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_client_message_id: uuid(clientMessageId),
      p_question: draft.question,
      p_options: draft.options,
    }),
  );
  if (
    result.message.deletedAt ||
    !result.message.poll ||
    result.message.body !== POLL_BODY_PREFIX + draft.question ||
    JSON.stringify(result.message.poll.options) !==
      JSON.stringify(draft.options)
  )
    throw new Error("Poll confirmation did not match the submitted question.");
  return result;
}

function parseUpdate(value: unknown) {
  const row = record(value);
  const sequence = count(row.sequence);
  if (!sequence) throw new Error("Invalid poll sequence.");
  return {
    messageId: uuid(row.messageId),
    sequence,
    poll: parsePollState(row.poll),
  };
}
export type PollUpdate = ReturnType<typeof parseUpdate>;

export async function setChatroomVote(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  messageId: string,
  userId: string,
  desired: number,
  expected: number | null,
) {
  const result = scope(
    await api.rpc("chatroom_vote_poll_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_message_id: uuid(messageId),
      p_choice: pollChoice(desired),
      p_expected_choice: expected === null ? null : pollChoice(expected),
    }),
    workspaceId,
  );
  const update = parseUpdate(result);
  if (
    result.conversationId !== conversationId ||
    update.messageId !== messageId ||
    ownVote(update.poll, userId) !== desired
  )
    throw new Error("Vote confirmation did not match the poll.");
  return { ...update, changed: flag(result.changed) };
}

export async function readChatroomPolls(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  sequences: number[],
) {
  const requested = [...new Set(sequences.map(count))];
  if (!requested.length || requested.length > 200 || requested.includes(0))
    throw new Error("Invalid poll update batch.");
  const result = scope(
    await api.rpc("chatroom_read_polls_v1", {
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
    throw new Error("Invalid poll update batch.");
  return updates;
}

export function preserveNewerPoll(
  current: ChatroomMessage | undefined,
  incoming: ChatroomMessage,
) {
  if (
    !incoming.deletedAt &&
    current?.poll &&
    incoming.poll &&
    current.poll.version > incoming.poll.version
  )
    return { ...incoming, poll: current.poll };
  return incoming;
}

export function applyPollUpdates(
  messages: ChatroomMessage[],
  updates: PollUpdate[],
) {
  const byId = new Map(updates.map((update) => [update.messageId, update]));
  let changed = false;
  const next = messages.map((message) => {
    const update = byId.get(message.id);
    if (
      !update ||
      update.sequence !== message.sequence ||
      message.deletedAt ||
      !message.poll ||
      update.poll.version <= message.poll.version
    )
      return message;
    changed = true;
    return { ...message, poll: update.poll };
  });
  return changed ? next : messages;
}
