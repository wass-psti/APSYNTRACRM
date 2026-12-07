import test from "node:test";
import assert from "node:assert/strict";
import {
  loadChatroomMessages,
  sendChatroomMessage,
  markChatroomRead,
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
