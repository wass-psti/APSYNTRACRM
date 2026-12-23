import test from "node:test";
import assert from "node:assert/strict";
import { OjtIdentityGate, ojtIdentityKey, renderOjtIdentityGate } from "../apps/TimeTracker/ojt-identity-gate.js";

const scope = {
  userId: "d613280d-907b-418f-b872-c0f6dd53e580",
  workspaceId: "11111111-1111-4111-8111-111111111111",
  boardId: "22222222-2222-4222-8222-222222222222",
  sessionId: "33333333-3333-4333-8333-333333333333",
};
const intern = { id: "44444444-4444-4444-8444-444444444444", name: "Intern A" };
const second = { id: "55555555-5555-4555-8555-555555555555", name: "Intern B" };

function setup() {
  const saved = new Map();
  const storage = {
    getItem: (key) => saved.get(key),
    setItem: (key, value) => saved.set(key, value),
    removeItem: (key) => saved.delete(key),
  };
  const calls = [];
  const client = {
    roster: async () => ({ mode: "SHARED_LOGIN", interns: [intern, second] }),
    snapshot: async (_, id) => {
      calls.push(id);
      return { internId: id, name: id === intern.id ? intern.name : second.name };
    },
  };
  return { gate: new OjtIdentityGate({ client, storage }), storage, saved, client, calls };
}

test("gate requires a current signed roster and a verified personal snapshot", async () => {
  const { gate, calls } = setup();
  await gate.prepare(scope);
  assert.equal(gate.status, "select");
  assert.equal(gate.identity(scope), null);
  assert.equal(await gate.confirm(scope, "unknown"), false);
  assert.equal(await gate.confirm(scope, intern.id), true);
  assert.deepEqual(gate.identity(scope), intern);
  assert.deepEqual(calls, [intern.id]);
});

test("refresh restores only the same signed session after a fresh roster and snapshot read", async () => {
  const { gate, storage, client, calls } = setup();
  await gate.prepare(scope);
  await gate.confirm(scope, intern.id);
  const refreshed = new OjtIdentityGate({ storage, client });
  await refreshed.prepare(scope);
  assert.deepEqual(refreshed.identity(scope), intern);
  assert.deepEqual(calls, [intern.id, intern.id]);
  const other = { ...scope, sessionId: "66666666-6666-4666-8666-666666666666" };
  assert.equal(refreshed.identity(other), null);
  await refreshed.prepare(other);
  assert.equal(refreshed.identity(other), null);
});

test("switching forgets the old selection and rejects a late result", async () => {
  const { gate, saved, client } = setup();
  await gate.prepare(scope);
  await gate.confirm(scope, intern.id);
  gate.reset({ forget: true });
  assert.equal(saved.has(ojtIdentityKey(scope)), false);
  await gate.prepare(scope);
  let complete;
  client.snapshot = () => new Promise((resolve) => { complete = resolve; });
  const pending = gate.confirm(scope, second.id);
  gate.reset({ forget: true });
  complete({ internId: second.id, name: second.name });
  assert.equal(await pending, false);
  assert.equal(gate.identity(scope), null);
});

test("disabled roster and mismatched snapshot fail closed", async () => {
  const { gate, client } = setup();
  client.roster = async () => ({ mode: "SHARED_DISABLED", interns: [] });
  await gate.prepare(scope);
  assert.equal(gate.status, "error");
  assert.equal(gate.identity(scope), null);
  client.roster = async () => ({ mode: "SHARED_LOGIN", interns: [intern] });
  await gate.prepare(scope, { force: true });
  client.snapshot = async () => ({ internId: second.id, name: second.name });
  assert.equal(await gate.confirm(scope, intern.id), false);
  assert.equal(gate.status, "error");
});

test("identity prompt escapes names and offers no attendance write action", async () => {
  const { gate, client } = setup();
  client.roster = async () => ({ mode: "SHARED_LOGIN", interns: [{ ...intern, name: "<script>" }] });
  await gate.prepare(scope);
  const html = renderOjtIdentityGate(gate, scope);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|tt-ojt-clock/);
  assert.match(html, /ojt-app-confirm/);
});
