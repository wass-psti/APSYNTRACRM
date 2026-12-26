import test from "node:test";
import assert from "node:assert/strict";
import {
  setChatroomArchived,
  loadChatroomConversations,
} from "../apps/Chatroom/ui/messaging-service.ts";
const workspaceId = "00000000-0000-4000-8000-000000000001",
  id = "30000000-0000-4000-8000-000000000001";
test("archive is capability-gated with zero unchanged writes and one signed desired state action", async () => {
  let calls = [];
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return {
        workspaceId,
        conversationId: id,
        archived: args.p_archived,
        archiveVersion: 5,
        changed: true,
      };
    },
  };
  await assert.rejects(
    setChatroomArchived(api, workspaceId, { id, lastSequence: 10 }, true),
    /unavailable/,
  );
  const row = { id, lastSequence: 10, archived: false, archiveVersion: 4 };
  assert.deepEqual(await setChatroomArchived(api, workspaceId, row, false), {
    archived: false,
    archiveVersion: 4,
    changed: false,
  });
  assert.equal(calls.length, 0);
  assert.deepEqual(await setChatroomArchived(api, workspaceId, row, true), {
    archived: true,
    archiveVersion: 5,
    changed: true,
  });
  assert.deepEqual(calls, [
    {
      name: "chatroom_set_archived_v1",
      args: {
        p_workspace_id: workspaceId,
        p_conversation_id: id,
        p_archived: true,
        p_expected_version: 4,
        p_expected_sequence: 10,
      },
    },
  ]);
});
test("rejects wrong conversation, version and workspace confirmations", async () => {
  for (const changes of [
    { conversationId: workspaceId },
    { archiveVersion: 2 },
    { workspaceId: id },
    { archived: false },
  ]) {
    const api = {
      rpc: async () => ({
        workspaceId,
        conversationId: id,
        archived: true,
        archiveVersion: 5,
        changed: true,
        ...changes,
      }),
    };
    await assert.rejects(
      setChatroomArchived(
        api,
        workspaceId,
        { id, lastSequence: 10, archived: false, archiveVersion: 4 },
        true,
      ),
    );
  }
});
