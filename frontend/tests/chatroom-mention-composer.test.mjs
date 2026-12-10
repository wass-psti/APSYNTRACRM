import test from "node:test";
import assert from "node:assert/strict";
import {
  findMentionQuery,
  insertMention,
  mentionCandidates,
  reconcileMentionDraft,
  prepareMentionDraft,
} from "../apps/Chatroom/ui/mention-draft.ts";
import {
  sendChatroomMessage,
  supportsChatroomMentions,
} from "../apps/Chatroom/ui/messaging-service.ts";

const a = { id: "20000000-0000-4000-8000-000000000001", name: "José" };
const b = { id: "20000000-0000-4000-8000-000000000002", name: "José" };
const workspace = "00000000-0000-4000-8000-000000000001";
const thread = "30000000-0000-4000-8000-000000000001";

test("query uses caret, excludes email and selected ranges", () => {
  assert.equal(findMentionQuery("email@jo", 8), null);
  assert.equal(findMentionQuery("@Jo", 2, 3), null);
  assert.deepEqual(findMentionQuery("😀 @Jo later", 6), {
    start: 3,
    end: 6,
    text: "Jo",
  });
  assert.deepEqual(mentionCandidates([a, b], a.id, "JO"), [b]);
});

test("mid-draft and repeated mentions preserve UUID and code-point offsets", () => {
  const initial = "😀 @Jo later";
  const first = insertMention(initial, [], findMentionQuery(initial, 6), a);
  assert.equal(first.body, "😀 @José later");
  assert.deepEqual(first.ranges, [
    { userId: a.id, displayName: a.name, start: 2, length: 5 },
  ]);
  const body = first.body + " @Jo";
  const second = insertMention(
    body,
    first.ranges,
    findMentionQuery(body, body.length),
    b,
  );
  assert.deepEqual(second.ranges.map((range) => range.userId), [a.id, b.id]);
  assert.equal(second.body, "😀 @José later @José ");
});

test("native edits shift valid identities and remove edited occurrences", () => {
  const first = insertMention("@Jo", [], findMentionQuery("@Jo", 3), a);
  assert.equal(
    reconcileMentionDraft(first.body, "X " + first.body, first.ranges, 2)[0]
      .start,
    2,
  );
  assert.deepEqual(
    reconcileMentionDraft(first.body, "@Jos ", first.ranges, 4),
    [],
  );
  assert.deepEqual(prepareMentionDraft("  @José  ", [
    { ...first.ranges[0], start: 2 },
  ]), { body: "@José", mentions: first.ranges });
});

test("positive scoped capability detection; legacy failures stay inactive", async () => {
  assert.equal(await supportsChatroomMentions({rpc: async () => {
    throw Error("missing RPC");
  }}, workspace, thread), false);
  assert.equal(await supportsChatroomMentions({rpc: async () => ({
    workspaceId: workspace, conversationId: thread, hasMore: false, mentions: [],
  })}, workspace, thread), true);
  assert.equal(await supportsChatroomMentions({rpc: async () => ({
    workspaceId: workspace, conversationId: a.id, hasMore: false, mentions: [],
  })}, workspace, thread), false);
});

test("selected mention sends v2, ordinary sends v1, no failure downgrade", async () => {
  const names = [];
  const api = {rpc: async (name, args) => {
    names.push(name);
    if (args.p_mentions) throw Error("send not confirmed");
    throw Error("ordinary send not confirmed");
  }};
  await assert.rejects(sendChatroomMessage(api, workspace, thread, a.id, "@José", [
    {userId: b.id, displayName: b.name, start: 0, length: 5},
  ]), /not confirmed/);
  await assert.rejects(sendChatroomMessage(api, workspace, thread, a.id, "@José"), /not confirmed/);
  assert.deepEqual(names, ["chatroom_send_message_v2", "chatroom_send_message_v1"]);
});
