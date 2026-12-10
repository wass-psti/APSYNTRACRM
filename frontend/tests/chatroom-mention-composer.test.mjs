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
  editChatroomMessage,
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

test("mention-aware edits retain revision and submit explicit empty arrays without fallback", async () => {
  const calls = [];
  const range = {userId: b.id, displayName: b.name, start: 2, length: 5};
  const api = {rpc: async (name, args) => {
    calls.push({name, args});
    return {
      workspaceId: workspace, conversationId: thread,
      message: {
        id: a.id, sequence: 1, senderId: a.id, senderName: a.name,
        body: args.p_body, revision: 4, recipientCount: 1,
        readCount: 1, deliveredCount: 1, createdAt: "2026-12-10T00:00:00Z",
        editedAt: "2026-12-10T00:01:00Z", deletedAt: null,
        ...(args.p_mentions === undefined ? {} : {mentions: args.p_mentions}),
      },
    };
  }};
  const updated = await editChatroomMessage(api, workspace, thread, a.id, 3, "😀 @José", [range]);
  assert.deepEqual(updated.mentions, [range]);
  assert.equal(calls[0].args.p_expected_revision, 3);
  assert.equal(calls[0].args.p_message_id, a.id);
  assert.equal(calls[0].name, "chatroom_edit_message_v2");
  await editChatroomMessage(api, workspace, thread, a.id, 3, "plain", []);
  assert.deepEqual(calls[1].args.p_mentions, []);
  assert.equal(calls[1].name, "chatroom_edit_message_v2");
  await editChatroomMessage(api, workspace, thread, a.id, 3, "legacy");
  assert.equal(calls[2].name, "chatroom_edit_message_v1");
  assert.equal("p_mentions" in calls[2].args, false);
  const errors = [];
  await assert.rejects(editChatroomMessage({rpc: async (name) => {
    errors.push(name);
    throw Error("revision conflict");
  }}, workspace, thread, a.id, 3, "plain", []), /revision conflict/);
  assert.deepEqual(errors, ["chatroom_edit_message_v2"]);
  await assert.rejects(editChatroomMessage(api, workspace, thread, a.id, 3, "plain", [range]), /mention range/);
  assert.equal(calls.length, 3);
});

test("retained historical names are not replaced by current directory labels", () => {
  const old = {userId: a.id, displayName: "Former name", start: 0, length: 12};
  const body = "@Former name";
  const shifted = reconcileMentionDraft(body, "😀 " + body, [old], 3);
  assert.deepEqual(shifted, [{...old, start: 2}]);
  assert.deepEqual(prepareMentionDraft("😀 " + body, shifted).mentions, shifted);
  assert.deepEqual(reconcileMentionDraft("😀 " + body, "ordinary", shifted, 8), []);
});
