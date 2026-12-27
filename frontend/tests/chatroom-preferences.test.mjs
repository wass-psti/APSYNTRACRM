import test from "node:test";
import assert from "node:assert/strict";
import {
  parsePreferences,
  isConversationMuted,
  setConversationPreference,
  MUTE_DURATIONS,
} from "../apps/Chatroom/ui/conversation-preferences.ts";
const workspaceId = "00000000-0000-4000-8000-000000000001",
  id = "30000000-0000-4000-8000-000000000001";
const preferences = {
  muteUntil: null,
  manualUnread: false,
  preferenceVersion: 0,
};
test("legacy gated, duration options and exact expiry without a polling request", () => {
  assert.equal(parsePreferences({}), undefined);
  assert.deepEqual(parsePreferences(preferences), preferences);
  assert.deepEqual(
    MUTE_DURATIONS.map((x) => x.minutes),
    [15, 60, 480, 1440, -1],
  );
  const until = "2026-12-26T01:00:00Z",
    expiry = Date.parse(until);
  assert.equal(isConversationMuted(until, expiry - 1), true);
  assert.equal(isConversationMuted(until, expiry), false);
  assert.equal(isConversationMuted("forever", expiry), true);
  assert.equal(isConversationMuted(null, expiry), false);
  assert.throws(() =>
    parsePreferences({ ...preferences, muteUntil: "invalid" }),
  );
});
test("personal preference signed mutation and unchanged actions", async () => {
  const calls = [];
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return {
        workspaceId,
        conversationId: id,
        muteUntil: "forever",
        manualUnread: false,
        preferenceVersion: 1,
        changed: true,
      };
    },
  };
  const row = { id, preferences };
  await assert.rejects(
    setConversationPreference(
      api,
      workspaceId,
      { id },
      { kind: "mute", minutes: 15 },
    ),
    /unavailable/,
  );
  await setConversationPreference(api, workspaceId, row, {
    kind: "unread",
    unread: false,
  });
  await setConversationPreference(api, workspaceId, row, {
    kind: "mute",
    minutes: 0,
  });
  assert.equal(calls.length, 0);
  const next = await setConversationPreference(api, workspaceId, row, {
    kind: "mute",
    minutes: -1,
  });
  assert.equal(next.muteUntil, "forever");
  assert.deepEqual(calls, [
    {
      name: "chatroom_set_preference_v1",
      args: {
        p_workspace_id: workspaceId,
        p_conversation_id: id,
        p_action: "mute",
        p_mute_minutes: -1,
        p_manual_unread: null,
        p_expected_version: 0,
      },
    },
  ]);
  await assert.rejects(
    setConversationPreference(api, workspaceId, row, {
      kind: "mute",
      minutes: 3,
    }),
    /duration/,
  );
});
test("unread reminder cannot forge cross-conversation or stale confirmation", async () => {
  for (const override of [
    { workspaceId: id },
    { conversationId: workspaceId },
    { manualUnread: false },
    { preferenceVersion: 3 },
  ]) {
    const api = {
      rpc: async () => ({
        workspaceId,
        conversationId: id,
        muteUntil: null,
        manualUnread: true,
        preferenceVersion: 1,
        changed: true,
        ...override,
      }),
    };
    await assert.rejects(
      setConversationPreference(
        api,
        workspaceId,
        { id, preferences },
        { kind: "unread", unread: true },
      ),
    );
  }
});
