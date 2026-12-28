import test from "node:test";
import assert from "node:assert/strict";
import {
  createChatroomForegroundGate,
  createChatroomReceiptCoordinator,
} from "../apps/Chatroom/ui/foreground-refresh.ts";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const userId = "00000000-0000-4000-8000-000000000002";
const conversationId = "00000000-0000-4000-8000-000000000003";
function fixture({ rpc } = {}) {
  const calls = [];
  let delivered = 0,
    read = 0,
    current = true,
    visible = true;
  const api = {
    async rpc(name, args) {
      calls.push([name, args.p_sequence]);
      if (rpc) await rpc(name, args);
      delivered = Math.max(delivered, args.p_sequence);
      if (name === "chatroom_mark_read_v1")
        read = Math.max(read, args.p_sequence);
      return {
        conversationId: args.p_conversation_id,
        lastDeliveredSequence: delivered,
        lastReadSequence: read,
      };
    },
  };
  const coordinator = createChatroomReceiptCoordinator();
  const request = {
    api,
    workspaceId,
    userId,
    conversationId,
    generation: 1,
    sequence: 5,
    isCurrent: () => current,
    visible: () => visible,
  };
  return {
    calls,
    ack: (overrides) => coordinator.acknowledge({ ...request, ...overrides }),
    setVisible: (v) => {
      visible = v;
    },
    setCurrent: (v) => {
      current = v;
    },
  };
}

test("100 clustered foreground wake events issue one refresh; fallback and re-entry remain available", () => {
  let now = 100,
    visible = true,
    online = true,
    reads = 0;
  const gate = createChatroomForegroundGate({
    refresh: () => reads++,
    visible: () => visible,
    online: () => online,
    now: () => now,
  });
  for (let i = 0; i < 100; i++) gate.wake();
  assert.equal(reads, 1);
  now += 30000;
  gate.wake();
  assert.equal(reads, 2);
  visible = false;
  gate.pause();
  gate.wake();
  assert.equal(reads, 2);
  visible = true;
  gate.wake();
  assert.equal(reads, 3);
  online = false;
  gate.pause();
  gate.wake();
  assert.equal(reads, 3);
  online = true;
  gate.wake();
  gate.wake();
  assert.equal(reads, 4);
});

test("visible read advances delivered and read together; 20 unchanged reloads issue no receipt RPC", async () => {
  const f = fixture();
  assert.equal(await f.ack(), true);
  for (let i = 0; i < 20; i++) assert.equal(await f.ack(), false);
  assert.deepEqual(f.calls, [["chatroom_mark_read_v1", 5]]);
  await f.ack({ sequence: 6 });
  assert.deepEqual(f.calls, [
    ["chatroom_mark_read_v1", 5],
    ["chatroom_mark_read_v1", 6],
  ]);
});

test("hidden messages are delivered only; showing the thread advances read once", async () => {
  const f = fixture();
  f.setVisible(false);
  await f.ack();
  await f.ack();
  f.setVisible(true);
  await f.ack();
  await f.ack();
  assert.deepEqual(f.calls, [
    ["chatroom_mark_delivered_v1", 5],
    ["chatroom_mark_read_v1", 5],
  ]);
});

test("a failed read records delivery but does not suppress a later signed read retry", async () => {
  let fail = true;
  const f = fixture({
    rpc: async (name) => {
      if (name === "chatroom_mark_read_v1" && fail) {
        fail = false;
        throw Error("temporary failure");
      }
    },
  });
  await f.ack();
  await f.ack();
  await f.ack();
  assert.deepEqual(f.calls, [
    ["chatroom_mark_read_v1", 5],
    ["chatroom_mark_delivered_v1", 5],
    ["chatroom_mark_read_v1", 5],
  ]);
});

test("overlapping message history loads coalesce receipt acknowledgements and advance a newer sequence", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const f = fixture({ rpc: () => gate });
  const first = f.ack(),
    same = f.ack(),
    newer = f.ack({ sequence: 6 });
  assert.deepEqual(f.calls, [["chatroom_mark_read_v1", 5]]);
  release();
  await Promise.all([first, same, newer]);
  assert.deepEqual(f.calls, [
    ["chatroom_mark_read_v1", 5],
    ["chatroom_mark_read_v1", 6],
  ]);
});

test("thread generation or identity changes cannot inherit old receipt proof", async () => {
  const f = fixture();
  await f.ack();
  await f.ack({ generation: 2 });
  await f.ack({
    generation: 2,
    conversationId: "00000000-0000-4000-8000-000000000009",
  });
  assert.equal(f.calls.length, 3);
  f.setCurrent(false);
  await f.ack({ sequence: 6 });
  assert.equal(f.calls.length, 3);
});

test("a stale foreground completion cannot issue queued receipt calls after leaving the thread", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const f = fixture({ rpc: () => gate });
  const first = f.ack(),
    after = f.ack({ sequence: 6 });
  f.setCurrent(false);
  release();
  await Promise.all([first, after]);
  assert.deepEqual(f.calls, [["chatroom_mark_read_v1", 5]]);
});
