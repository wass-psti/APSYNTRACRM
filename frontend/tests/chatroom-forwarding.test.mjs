import test from "node:test";
import assert from "node:assert/strict";
import {
  buildForwardTargets,
  forwardChatroomMessage,
} from "../apps/Chatroom/ui/forwarding-service.ts";
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const w = id(1),
  a = id(2),
  b = id(3),
  c = id(4),
  src = id(5),
  dst = id(6),
  msg = id(7),
  key = id(8);
const source = {
  id: msg,
  revision: 0,
  body: "source",
  senderId: b,
  forwarded: false,
  media: null,
  deletedAt: null,
};
const saved = {
  ...source,
  id: id(9),
  senderId: a,
  senderName: "Actor",
  forwarded: true,
  sequence: 1,
  createdAt: "2026-12-26T00:00:00Z",
  recipientCount: 1,
  readCount: 0,
  deliveredCount: 0,
  reply: null,
  mentions: [],
};
const auth = { userId: a, isSignedIn: true };
const target = {
  key: "conversation:" + dst,
  id: dst,
  kind: "direct",
  name: "Peer",
  detail: "Direct conversation",
};
test("recipient picker deduplicates direct contacts and retains groups", () => {
  const contacts = [
    { id: a, name: "Me" },
    { id: b, name: "Same name", departmentName: "IT" },
    { id: c, name: "Same name", company: "PSTI" },
  ];
  const rows = buildForwardTargets(
    [
      {
        id: dst,
        kind: "direct",
        displayName: "Same name",
        participants: [{ id: a }, { id: b }],
      },
      {
        id: id(10),
        kind: "group",
        displayName: "Group",
        participants: [{ id: a }, { id: b }, { id: c }],
      },
    ],
    contacts,
    a,
  );
  assert.deepEqual(
    rows.map((x) => x.key),
    ["conversation:" + dst, "conversation:" + id(10), "contact:" + c],
  );
  assert.match(rows[0].detail, /IT/);
  assert.match(rows[2].detail, /PSTI/);
});
test("text forwarding uses one signed request with only source identity/revision and destination", async () => {
  const calls = [];
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { replayed: false, message: saved };
    },
  };
  const attempt = { clientId: key };
  await forwardChatroomMessage(
    api,
    auth,
    w,
    a,
    src,
    source,
    target,
    attempt,
    async () => {
      throw Error("text must not read bytes");
    },
  );
  assert.deepEqual(calls, [
    {
      name: "chatroom_forward_message_v1",
      args: {
        p_workspace_id: w,
        p_source_conversation_id: src,
        p_source_message_id: msg,
        p_source_revision: 0,
        p_conversation_id: dst,
        p_client_message_id: key,
      },
    },
  ]);
  assert.equal(attempt.destinationId, dst);
});
test("retry preserves destination and exact client key; new contact opens once", async () => {
  let writes = 0;
  const calls = [];
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "chatroom_open_direct_v1")
        return { id: dst, kind: "direct", created: true };
      if (++writes === 1) throw Error("lost confirmation");
      return { replayed: true, message: saved };
    },
  };
  const attempt = { clientId: key };
  const contact = {
    key: "contact:" + c,
    id: c,
    kind: "contact",
    name: "Peer",
    detail: "New direct conversation",
  };
  await assert.rejects(
    forwardChatroomMessage(
      api,
      auth,
      w,
      a,
      src,
      source,
      contact,
      attempt,
      async () => null,
    ),
  );
  const result = await forwardChatroomMessage(
    api,
    auth,
    w,
    a,
    src,
    source,
    contact,
    attempt,
    async () => null,
  );
  assert.equal(result.replayed, true);
  assert.equal(
    calls.filter((x) => x.name === "chatroom_open_direct_v1").length,
    1,
  );
  assert.deepEqual(calls[1], calls[2]);
});
test("legacy, deleted, mismatched confirmations and session changes rejected", async () => {
  let calls = 0;
  const api = {
    rpc: async () => {
      calls++;
      return { replayed: false, message: { ...saved, forwarded: false } };
    },
  };
  for (const invalid of [
    { ...source, forwarded: undefined },
    { ...source, deletedAt: "2026-12-26" },
    source,
  ]) {
    const session = invalid === source ? { ...auth, userId: b } : auth;
    await assert.rejects(
      forwardChatroomMessage(
        api,
        session,
        w,
        a,
        src,
        invalid,
        target,
        { clientId: key },
        async () => null,
      ),
    );
  }
  assert.equal(calls, 0);
  await assert.rejects(
    forwardChatroomMessage(
      api,
      auth,
      w,
      a,
      src,
      source,
      target,
      { clientId: key },
      async () => null,
    ),
  );
});
