import {
  count,
  flag,
  items,
  record,
  scope,
  uuid,
  type ChatroomApi,
} from "./protocol.ts";
import type { UnreadMention } from "./mention-contract.ts";

export async function loadUnreadMentions(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
): Promise<UnreadMention[]> {
  const mentions: UnreadMention[] = [];
  const seen = new Set<string>();
  let before: number | null = null;
  for (;;) {
    const result = scope(
      await api.rpc("chatroom_list_mentions_v1", {
        p_workspace_id: uuid(workspaceId),
        p_conversation_id: uuid(conversationId),
        p_before_sequence: before,
        p_limit: 100,
      }),
      workspaceId,
    );
    if (result.conversationId !== conversationId)
      throw new Error("Chatroom mention thread mismatch.");
    const page = items(result.mentions);
    if (page.length > 100) throw new Error("Invalid Chatroom mention page.");
    for (const value of page) {
      const row = record(value);
      const mention = {
        messageId: uuid(row.messageId),
        sequence: count(row.sequence),
        introducedRevision: count(row.introducedRevision),
      };
      if (
        !mention.sequence ||
        (before !== null && mention.sequence >= before) ||
        seen.has(mention.messageId)
      )
        throw new Error("Invalid Chatroom mention ordering.");
      seen.add(mention.messageId);
      mentions.push(mention);
      before = mention.sequence;
    }
    if (!flag(result.hasMore)) return mentions;
    if (!page.length) throw new Error("Invalid empty Chatroom mention page.");
  }
}

export async function acknowledgeMention(
  api: ChatroomApi,
  workspaceId: string,
  conversationId: string,
  mention: UnreadMention,
) {
  const result = scope(
    await api.rpc("chatroom_mark_mention_read_v1", {
      p_workspace_id: uuid(workspaceId),
      p_conversation_id: uuid(conversationId),
      p_message_id: uuid(mention.messageId),
      p_introduced_revision: count(mention.introducedRevision),
    }),
    workspaceId,
  );
  if (
    result.conversationId !== conversationId ||
    result.messageId !== mention.messageId ||
    result.introducedRevision !== mention.introducedRevision
  )
    throw new Error("Chatroom mention acknowledgement mismatch.");
  return flag(result.changed);
}
