import test from "node:test";
import assert from "node:assert/strict";
import {
  loadChatroomMessages,
  sendChatroomMessage,
  markChatroomRead,
  loadChatroomMessageWindow,
  loadChatroomConversations,
  editChatroomMessage,
  deleteChatroomMessage,
  deleteChatroomConversation,
  changeChatroomGroupMember,
  addChatroomGroupMembers,
} from "../apps/Chatroom/ui/messaging-service.ts";

const workspace = "00000000-0000-4000-8000-000000000001";
const conversation = "30000000-0000-4000-8000-000000000001";
const actor = "20000000-0000-4000-8000-000000000001";
const key = "40000000-0000-4000-8000-000000000001";
const message = {
  id: key,
  sequence: 1,
  senderId: actor,
  senderName: "Test",
  body: "Hello",
  createdAt: "2026-12-07T00:00:00Z",
  recipientCount: 1,
  deliveredCount: 0,
  readCount: 0,
};

test("send preserves caller idempotency identifier and parses persisted server order", async () => {
  const calls = [];
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return { message, replayed: true };
    },
  };
  const result = await sendChatroomMessage(
    api,
    workspace,
    conversation,
    key,
    "Hello",
  );
  assert.equal(result.message.sequence, 1);
  assert.equal(result.replayed, true);
  assert.deepEqual(calls[0], {
    name: "chatroom_send_message_v1",
    args: {
      p_workspace_id: workspace,
      p_conversation_id: conversation,
      p_client_message_id: key,
      p_body: "Hello",
    },
  });
});
test("message reads validate thread, sequence and receipt consistency", async () => {
  const response = {
    workspaceId: workspace,
    conversationId: conversation,
    hasMore: false,
    messages: [message],
  };
  assert.equal(
    (
      await loadChatroomMessages(
        { rpc: async () => response },
        workspace,
        conversation,
      )
    ).messages.length,
    1,
  );
  await assert.rejects(
    loadChatroomMessages(
      { rpc: async () => ({ ...response, conversationId: actor }) },
      workspace,
      conversation,
    ),
    /thread mismatch/,
  );
  await assert.rejects(
    loadChatroomMessages(
      {
        rpc: async () => ({
          ...response,
          messages: [message, { ...message, id: actor, sequence: 3 }],
        }),
      },
      workspace,
      conversation,
    ),
    /ordering/,
  );
  await assert.rejects(
    loadChatroomMessages(
      {
        rpc: async () => ({
          ...response,
          messages: [{ ...message, readCount: 1 }],
        }),
      },
      workspace,
      conversation,
    ),
    /receipt/,
  );
});
test("read receipt is authoritative and monotonic", async () => {
  const api = {
    rpc: async () => ({
      conversationId: conversation,
      lastDeliveredSequence: 2,
      lastReadSequence: 2,
    }),
  };
  assert.equal(await markChatroomRead(api, workspace, conversation, 1), 2);
  await assert.rejects(
    markChatroomRead(api, workspace, conversation, 3),
    /Invalid Chatroom receipt/,
  );
});

test("management responses preserve scope, tombstones and expected revisions", async () => {
  const calls = [];
  const edited = {
    ...message,
    revision: 1,
    editedAt: message.createdAt,
    body: "Changed",
  };
  const deleted = {
    ...edited,
    revision: 2,
    deletedAt: message.createdAt,
    body: "Do not display",
  };
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return {
        workspaceId: workspace,
        conversationId: conversation,
        message: name.includes("delete_message") ? deleted : edited,
        deleted: true,
        participantId: actor,
        changed: true,
      };
    },
  };
  assert.equal(
    (await editChatroomMessage(api, workspace, conversation, key, 0, "Changed"))
      .body,
    "Changed",
  );
  assert.equal(calls[0].args.p_expected_revision, 0);
  assert.equal(
    (await deleteChatroomMessage(api, workspace, conversation, key, 1)).body,
    "Message deleted",
  );
  await deleteChatroomConversation(api, workspace, conversation, 8);
  assert.equal(calls[2].args.p_expected_sequence, 8);
  assert.equal(
    await changeChatroomGroupMember(api, workspace, conversation, actor, true),
    true,
  );
  assert.equal(calls[3].args.p_add, true);
  await assert.rejects(
    editChatroomMessage(
      {
        rpc: async () => ({
          workspaceId: workspace,
          conversationId: actor,
          message: edited,
        }),
      },
      workspace,
      conversation,
      key,
      0,
      "Changed",
    ),
    /thread mismatch/,
  );
});
test("new group may retain two participants; old backend remains compatible", async () => {
  const participants = [actor, key].map((id) => ({
    id,
    name: "Member",
    lastReadSequence: 0,
    lastDeliveredSequence: 0,
  }));
  const group = {
    id: conversation,
    kind: "group",
    title: "Group",
    displayName: "Group",
    participants,
    lastMessage: null,
    lastMessageAt: null,
    createdAt: message.createdAt,
    unreadCount: 0,
    managementVersion: 1,
    canManageMembers: true,
    lastSequence: 8,
  };
  const api = {
    rpc: async () => ({ workspaceId: workspace, conversations: [group] }),
  };
  assert.equal(
    (await loadChatroomConversations(api, workspace))[0].canManageMembers,
    true,
  );
  await assert.rejects(
    loadChatroomConversations(
      {
        rpc: async () => ({
          workspaceId: workspace,
          conversations: [{ ...group, managementVersion: undefined }],
        }),
      },
      workspace,
    ),
    /participants/,
  );
});
test("refresh includes already loaded older pages and honors an authoritative history floor", async () => {
  const rows = Array.from({ length: 61 }, (_, index) => ({
    ...message,
    id: `40000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    sequence: index + 1,
    revision: 0,
  }));
  const api = {
    rpc: async (_name, args) => {
      const eligible = rows.filter(
        (row) =>
          row.sequence > 5 &&
          (args.p_before_sequence == null ||
            row.sequence < args.p_before_sequence),
      );
      return {
        workspaceId: workspace,
        conversationId: conversation,
        messages: eligible.slice(-50),
        hasMore: eligible.length > 50,
      };
    },
  };
  const page = await loadChatroomMessageWindow(
    api,
    workspace,
    conversation,
    50,
    6,
  );
  assert.equal(page.messages.length, 56);
  assert.equal(page.messages[0].sequence, 6);
  assert.equal(page.hasMore, false);
});

test("batch add sends one unique selection and validates the complete response", async () => {
  const calls = [];
  const response = {
    workspaceId: workspace,
    conversationId: conversation,
    addedParticipantIds: [actor],
    alreadyMemberIds: [key],
  };
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return response;
    },
  };
  assert.deepEqual(
    await addChatroomGroupMembers(api, workspace, conversation, [
      actor,
      key,
      actor,
    ]),
    { addedParticipantIds: [actor], alreadyMemberIds: [key] },
  );
  assert.deepEqual(calls, [
    {
      name: "chatroom_add_group_members_v1",
      args: {
        p_workspace_id: workspace,
        p_conversation_id: conversation,
        p_user_ids: [actor, key],
      },
    },
  ]);
  await assert.rejects(
    addChatroomGroupMembers(api, workspace, conversation, []),
    /Select at least/,
  );
  assert.equal(calls.length, 1);
  for (const invalid of [
    { ...response, alreadyMemberIds: [actor] },
    { ...response, alreadyMemberIds: [] },
    { ...response, conversationId: actor },
  ]) {
    await assert.rejects(
      addChatroomGroupMembers(
        { rpc: async () => invalid },
        workspace,
        conversation,
        [actor, key],
      ),
    );
  }
});
