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

export interface DiscoveryMessage {
  id: string;
  sequence: number;
  senderName: string;
  body: string;
  createdAt: string;
  isPoll?: boolean;
}
async function request(
  api: ChatroomApi,
  name: string,
  workspaceId: string,
  conversationId: string,
  parameters: Record<string, unknown> = {},
) {
  const result = scope(
    await api.rpc(name, {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      ...parameters,
    }),
    workspaceId,
  );
  if (result.conversationId !== conversationId)
    throw new Error("Chatroom discovery scope mismatch.");
  return result;
}
function rows(
  result: Record<string, unknown>,
  limit: number,
): DiscoveryMessage[] {
  const messages = unique(
    items(result.messages).map((value) => {
      const row = record(value);
      const sequence = count(row.sequence);
      if (!sequence) throw new Error("Invalid message sequence.");
      return {
        id: uuid(row.id),
        sequence,
        senderName: text(row.senderName),
        body: text(row.body),
        createdAt: timestamp(row.createdAt),
        ...(row.isPoll === true ? { isPoll: true } : {}),
      };
    }),
  );
  if (messages.length > limit) throw new Error("Invalid discovery page.");
  return messages;
}
export async function listPins(
  api: ChatroomApi,
  workspace: string,
  conversation: string,
) {
  return rows(
    await request(api, "chatroom_list_pins_v1", workspace, conversation),
    50,
  );
}
export async function setPin(
  api: ChatroomApi,
  workspace: string,
  conversation: string,
  id: string,
  pinned: boolean,
) {
  const result = await request(
    api,
    "chatroom_set_pin_v1",
    workspace,
    conversation,
    { p_message_id: uuid(id), p_pinned: pinned },
  );
  if (result.messageId !== id || flag(result.pinned) !== pinned)
    throw new Error("Invalid pin confirmation.");
  return flag(result.changed);
}
export async function searchMessages(
  api: ChatroomApi,
  workspace: string,
  conversation: string,
  query: string,
  before: number | null = null,
) {
  const term = query.trim();
  if (term.length < 3 || term.length > 120)
    throw new Error("Enter 3–120 characters.");
  const result = await request(
    api,
    "chatroom_search_messages_v1",
    workspace,
    conversation,
    { p_query: term, p_before_sequence: before },
  );
  const messages = rows(result, 30);
  if (
    messages.some(
      (m, i) =>
        (before !== null && m.sequence >= before) ||
        (i > 0 && m.sequence >= messages[i - 1].sequence),
    )
  )
    throw new Error("Invalid search ordering.");
  return { messages, hasMore: flag(result.hasMore) };
}
