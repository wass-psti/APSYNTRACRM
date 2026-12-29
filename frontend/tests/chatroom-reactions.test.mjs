import assert from "node:assert/strict";
import test from "node:test";
import {
  parseReactionState,
  ownReaction,
  pendingReactionEntries,
} from "../apps/Chatroom/ui/reaction-contract.ts";
import {
  applyReactionUpdates,
  preserveNewerReactions,
  readChatroomReactions,
  setChatroomReaction,
} from "../apps/Chatroom/ui/reaction-service.ts";
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const w = id(1),
  c = id(2),
  m = id(3),
  u = id(4),
  other = id(5);
const entry = { userId: u, name: "User", reaction: "love" };
const state = { version: 2, entries: [entry] };
const update = { messageId: m, sequence: 1, reactionState: state };
test("strict reaction parsing and actor uniqueness", () => {
  assert.deepEqual(parseReactionState(state), state);
  assert.equal(ownReaction(state, u), "love");
  assert.equal(ownReaction(state, other), null);
  for (const invalid of [
    { version: -1, entries: [] },
    { version: 1, entries: [entry, entry] },
    { version: 1, entries: [{ ...entry, reaction: "unsupported" }] },
  ])
    assert.throws(() => parseReactionState(invalid));
});
test("one signed desired-state write; mismatched confirmation denied", async () => {
  let calls = [];
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { workspaceId: w, conversationId: c, ...update, changed: true };
    },
  };
  await setChatroomReaction(api, w, c, m, u, "love", null);
  assert.deepEqual(calls, [
    {
      name: "chatroom_set_reaction_v1",
      args: {
        p_workspace_id: w,
        p_conversation_id: c,
        p_message_id: m,
        p_reaction: "love",
        p_expected_reaction: null,
      },
    },
  ]);
  await assert.rejects(setChatroomReaction(api, w, c, m, u, "like", "love"));
});
test("one coalesced signed batch; no unrequested rows", async () => {
  let calls = [];
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { workspaceId: w, conversationId: c, items: [update] };
    },
  };
  assert.deepEqual(await readChatroomReactions(api, w, c, [1, 1, 2]), [update]);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args.p_sequences, [1, 2]);
  await assert.rejects(readChatroomReactions(api, w, c, [2]));
  await assert.rejects(
    readChatroomReactions(
      api,
      w,
      c,
      Array.from({ length: 201 }, (_, i) => i + 1),
    ),
  );
});
test("reaction deltas preserve unrelated object identity and never resurrect deleted data", () => {
  const current = [
    { id: m, sequence: 1, reactionState: { version: 0, entries: [] } },
    { id: id(6), sequence: 2 },
  ];
  const next = applyReactionUpdates(current, [update]);
  assert.deepEqual(next[0].reactionState, state);
  assert.equal(next[1], current[1]);
  assert.equal(applyReactionUpdates(next, [update]), next);
  assert.equal(
    applyReactionUpdates(next, [
      { ...update, reactionState: { version: 1, entries: [] } },
    ]),
    next,
  );
  const deleted = [
    {
      ...next[0],
      deletedAt: "2026-12-26",
      reactionState: { version: 2, entries: [] },
    },
  ];
  assert.equal(
    applyReactionUpdates(deleted, [
      { ...update, reactionState: { version: 3, entries: [entry] } },
    ]),
    deleted,
  );
  assert.deepEqual(
    preserveNewerReactions(next[0], current[0]).reactionState,
    state,
  );
  assert.deepEqual(
    preserveNewerReactions(next[0], deleted[0]).reactionState.entries,
    [],
  );
});

test("pending own feedback preserves signed state, version, and peer order", () => {
  const peer = { userId: other, name: "Peer", reaction: "like" };
  const base = { version: 5, entries: [peer, entry] };
  assert.deepEqual(
    pendingReactionEntries(base, u, {
      userId: u,
      expected: "love",
      desired: "wow",
    }),
    [peer, { ...entry, reaction: "wow" }],
  );
  assert.deepEqual(
    pendingReactionEntries(base, u, {
      userId: u,
      expected: "love",
      desired: null,
    }),
    [peer],
  );
  assert.deepEqual(base, { version: 5, entries: [peer, entry] });
});
test("pending overlay cannot hide conflicting authoritative actor or cross-account state", () => {
  const intent = { userId: u, expected: null, desired: "love" };
  assert.equal(pendingReactionEntries(state, u, intent), state.entries);
  assert.equal(
    pendingReactionEntries({ version: 0, entries: [] }, other, intent).length,
    0,
  );
  const base = { version: 0, entries: [] };
  assert.deepEqual(pendingReactionEntries(base, u, intent), [
    { userId: u, name: "You", reaction: "love" },
  ]);
});
