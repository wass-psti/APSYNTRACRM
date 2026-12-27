import test from "node:test";
import assert from "node:assert/strict";
import {
  listPins,
  setPin,
  searchMessages,
} from "../apps/Chatroom/ui/message-discovery.ts";
const workspaceId = "00000000-0000-4000-8000-000000000001",
  conversationId = "30000000-0000-4000-8000-000000000001",
  id = "40000000-0000-4000-8000-000000000001";
const row = {
  id,
  sequence: 10,
  body: "Original result",
  senderName: "Test",
  createdAt: "2026-12-27T00:00:00Z",
};
test("signed search scope, exact cursor, one request per page", async () => {
  const calls = [];
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { workspaceId, conversationId, messages: [row], hasMore: true };
    },
  };
  assert.deepEqual(
    await searchMessages(api, workspaceId, conversationId, "result", 12),
    { messages: [row], hasMore: true },
  );
  assert.deepEqual(calls, [
    {
      name: "chatroom_search_messages_v1",
      args: {
        p_workspace_id: workspaceId,
        p_conversation_id: conversationId,
        p_query: "result",
        p_before_sequence: 12,
      },
    },
  ]);
  await assert.rejects(
    searchMessages(api, workspaceId, conversationId, "result", 10),
    /ordering/,
  );
  await assert.rejects(
    searchMessages(api, workspaceId, conversationId, "x"),
    /3–120/,
  );
});
test("pin confirmation, no inferred scope", async () => {
  const api = {
    rpc: async (name) => ({
      workspaceId,
      conversationId,
      ...(name === "chatroom_list_pins_v1"
        ? { messages: [row] }
        : { messageId: id, pinned: true, changed: false }),
    }),
  };
  assert.deepEqual(await listPins(api, workspaceId, conversationId), [row]);
  assert.equal(await setPin(api, workspaceId, conversationId, id, true), false);
  await assert.rejects(
    setPin(api, workspaceId, conversationId, id, false),
    /confirmation/,
  );
  await assert.rejects(listPins(api, workspaceId, id), /scope/);
});
