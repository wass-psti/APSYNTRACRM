import assert from "node:assert/strict";
import test from "node:test";
import {
  createBrowserCommandRecoveryStore,
  createCommandRecoveryStore,
} from "../apps/Intracom/command-recovery.js";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const userId = "00000000-0000-4000-8000-000000000011";
const otherUserId = "00000000-0000-4000-8000-000000000012";
const firstRequest = "00000000-0000-4000-8000-000000000091";
const secondRequest = "00000000-0000-4000-8000-000000000092";

function memoryStorage() {
  const values = new Map();
  return {
    values,
    get length() {
      return values.size;
    },
    key(index) {
      return [...values.keys()][index] ?? null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    getItem(key) {
      return values.get(key) ?? null;
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

test("browser recovery adapter uses injected storage and stores only opaque IDs", () => {
  const storage = memoryStorage();
  const store = createBrowserCommandRecoveryStore({
    storage,
    workspaceId,
    userId,
  });

  assert.equal(store.remember(firstRequest), true);
  assert.deepEqual(store.pending(), [firstRequest]);
  assert.deepEqual([...storage.values.values()], ["1"]);
});

test("browser recovery adapter degrades when storage is unavailable", () => {
  const store = createBrowserCommandRecoveryStore({
    storage: null,
    workspaceId,
    userId,
  });

  assert.equal(store.remember(firstRequest), false);
  assert.equal(store.clear(firstRequest), false);
  assert.deepEqual(store.pending(), []);
});

test("command recovery stores only opaque request IDs", () => {
  const storage = memoryStorage();
  const store = createCommandRecoveryStore({ storage, workspaceId, userId });

  assert.equal(store.remember(firstRequest), true);
  assert.equal(store.remember(secondRequest), true);
  assert.deepEqual(store.pending(), [firstRequest, secondRequest]);
  assert.deepEqual([...storage.values.values()], ["1", "1"]);
  assert.equal(
    [...storage.values.keys()].every((key) => key.includes(userId)),
    true,
  );
});

test("command recovery is scoped to the signed workspace and user", () => {
  const storage = memoryStorage();
  const owner = createCommandRecoveryStore({ storage, workspaceId, userId });
  const otherUser = createCommandRecoveryStore({
    storage,
    workspaceId,
    userId: otherUserId,
  });

  owner.remember(firstRequest);

  assert.deepEqual(owner.pending(), [firstRequest]);
  assert.deepEqual(otherUser.pending(), []);
});

test("command recovery clears only the resolved request", () => {
  const storage = memoryStorage();
  const store = createCommandRecoveryStore({ storage, workspaceId, userId });

  store.remember(firstRequest);
  store.remember(secondRequest);

  assert.equal(store.clear(firstRequest), true);
  assert.deepEqual(store.pending(), [secondRequest]);
  assert.equal(store.clear(secondRequest), true);
  assert.deepEqual(store.pending(), []);
});

test("command recovery rejects invalid identifiers", () => {
  const storage = memoryStorage();
  const store = createCommandRecoveryStore({ storage, workspaceId, userId });

  assert.equal(store.remember("not-a-uuid"), false);
  assert.equal(store.clear("not-a-uuid"), false);
  assert.deepEqual(store.pending(), []);
});

test("command recovery degrades safely when browser storage is unavailable", () => {
  const store = createCommandRecoveryStore({
    storage: null,
    workspaceId,
    userId,
  });

  assert.equal(store.remember(firstRequest), false);
  assert.equal(store.clear(firstRequest), false);
  assert.deepEqual(store.pending(), []);
});

test("command recovery catches browser storage failures", () => {
  const storage = {
    get length() {
      throw new Error("storage disabled");
    },
    key() {
      throw new Error("storage disabled");
    },
    setItem() {
      throw new Error("storage disabled");
    },
    removeItem() {
      throw new Error("storage disabled");
    },
  };
  const store = createCommandRecoveryStore({ storage, workspaceId, userId });

  assert.equal(store.remember(firstRequest), false);
  assert.equal(store.clear(firstRequest), false);
  assert.deepEqual(store.pending(), []);
});
