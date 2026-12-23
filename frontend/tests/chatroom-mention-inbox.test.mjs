import test from "node:test";
import assert from "node:assert/strict";
import { loadUnreadMentions, acknowledgeMention } from "../apps/Chatroom/ui/mention-inbox-service.ts";

const workspace = "00000000-0000-4000-8000-000000000001";
const thread = "30000000-0000-4000-8000-000000000001";
const mention = (sequence, introducedRevision = 0) => ({
  messageId: "40000000-0000-4000-8000-" + String(sequence).padStart(12, "0"),
  sequence,
  introducedRevision,
});
const page = (mentions, hasMore = false) => ({
  workspaceId: workspace, conversationId: thread, mentions, hasMore,
});

test("all unread mention pages are counted and ordered", async () => {
  const calls = [];
  const rows = Array.from({ length: 105 }, (_, i) => mention(105 - i));
  const api = { rpc: async (name, args) => {
    assert.equal(name, "chatroom_list_mentions_v1");
    calls.push(args.p_before_sequence);
    return args.p_before_sequence === null
      ? page(rows.slice(0, 100), true) : page(rows.slice(100));
  }};
  assert.deepEqual(await loadUnreadMentions(api, workspace, thread), rows);
  assert.deepEqual(calls, [null, 6]);
});

test("invalid scope, duplicate order and empty cursor cannot produce a count", async () => {
  for (const value of [
    { ...page([]), workspaceId: thread },
    { ...page([]), conversationId: workspace },
    page([mention(2), mention(2)]),
    page([], true),
  ]) {
    await assert.rejects(loadUnreadMentions({rpc: async () => value}, workspace, thread));
  }
});

test("read acknowledgement transmits exact introduction revision and validates response", async () => {
  const row = mention(12, 3);
  const rpc = async (name, args) => {
    assert.equal(name, "chatroom_mark_mention_read_v1");
    assert.equal(args.p_introduced_revision, 3);
    assert.equal(args.p_message_id, row.messageId);
    return {workspaceId: workspace, conversationId: thread,
      messageId: row.messageId, introducedRevision: 3, changed: false};
  };
  assert.equal(await acknowledgeMention({rpc}, workspace, thread, row), false);
  await assert.rejects(acknowledgeMention({rpc: async () => ({
    ...(await rpc("chatroom_mark_mention_read_v1", {p_introduced_revision: 3,p_message_id: row.messageId})),
    introducedRevision: 4,
  })}, workspace, thread, row), /mismatch/);
});
