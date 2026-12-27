import { searchMessages } from "../apps/Chatroom/ui/message-discovery.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  pollDraft,
  parsePollState,
  ownVote,
} from "../apps/Chatroom/ui/poll-contract.ts";
import {
  createChatroomPoll,
  setChatroomVote,
  readChatroomPolls,
  preserveNewerPoll,
  applyPollUpdates,
} from "../apps/Chatroom/ui/poll-service.ts";
import {
  loadChatroomConversations,
  loadChatroomMessages,
} from "../apps/Chatroom/ui/messaging-service.ts";

const W = "00000000-0000-4000-8000-000000000001";
const C = "20000000-0000-4000-8000-000000000001";
const A = "20000000-0000-4000-8000-000000000002";
const B = "20000000-0000-4000-8000-000000000003";
const MID = "20000000-0000-4000-8000-000000000004";
const CLIENT = "20000000-0000-4000-8000-000000000005";
const DATE = "2026-12-27T10:00:00Z";
const P0 = { options: ["Morning", "Afternoon"], votes: [], version: 0 };
const P1 = {
  ...P0,
  votes: [{ userId: A, name: "Alpha", choice: 1 }],
  version: 1,
};
const P2 = {
  ...P0,
  votes: [{ userId: A, name: "Alpha", choice: 2 }],
  version: 2,
};
const message = (poll = P0) => ({
  id: MID,
  sequence: 1,
  senderId: A,
  senderName: "Alpha",
  body: "Poll: Meeting time?",
  media: null,
  createdAt: DATE,
  editedAt: null,
  deletedAt: null,
  revision: 0,
  recipientCount: 2,
  deliveredCount: 0,
  readCount: 0,
  poll,
});
const api = (result, calls = []) => ({
  rpc: async (name, args) => {
    calls.push([name, args]);
    return result;
  },
});

test("poll question and choices normalize and validate length, uniqueness and count", () => {
  assert.deepEqual(pollDraft(" Meeting? ", [" A ", "B"]), {
    question: "Meeting?",
    options: ["A", "B"],
  });
  for (const [question, options] of [
    ["", ["A", "B"]],
    ["x".repeat(501), ["A", "B"]],
    ["Q", ["A"]],
    ["Q", ["A", "a"]],
    ["Q", ["A", " "]],
    ["Q", ["A", "x".repeat(121)]],
    ["Q", Array.from({ length: 11 }, (_, i) => String(i))],
  ])
    assert.throws(() => pollDraft(question, options));
  assert.equal(
    pollDraft("😀".repeat(500), ["😀".repeat(120), "B"]).question.length,
    1000,
  );
});

test("poll projection rejects impossible choices, duplicate people and old version", () => {
  assert.equal(ownVote(parsePollState(P2), A), 2);
  assert.equal(ownVote(parsePollState(P2), B), null);
  assert.throws(() => parsePollState({ ...P1, version: 0 }));
  assert.throws(() =>
    parsePollState({ ...P1, votes: [P1.votes[0], P1.votes[0]], version: 2 }),
  );
  assert.throws(() =>
    parsePollState({ ...P1, votes: [{ ...P1.votes[0], choice: 3 }] }),
  );
  assert.throws(() =>
    parsePollState({ ...P1, options: [" Morning", "Afternoon"] }),
  );
});

test("create poll sends one signed mutation and verifies exact question/options", async () => {
  const calls = [];
  const created = await createChatroomPoll(
    api({ replayed: false, message: message() }, calls),
    W,
    C,
    CLIENT,
    "Meeting time?",
    P0.options,
  );
  assert.equal(created.message.id, MID);
  assert.deepEqual(calls, [
    [
      "chatroom_create_poll_v1",
      {
        p_workspace_id: W,
        p_conversation_id: C,
        p_client_message_id: CLIENT,
        p_question: "Meeting time?",
        p_options: P0.options,
      },
    ],
  ]);
  await assert.rejects(
    createChatroomPoll(
      api({ replayed: false, message: message() }),
      W,
      C,
      CLIENT,
      "Other question",
      P0.options,
    ),
  );
});

test("vote validates signed response and sends expected previous choice", async () => {
  const calls = [];
  const response = {
    workspaceId: W,
    conversationId: C,
    messageId: MID,
    sequence: 1,
    changed: true,
    poll: P2,
  };
  let result = await setChatroomVote(api(response, calls), W, C, MID, A, 2, 1);
  assert.equal(result.changed, true);
  assert.deepEqual(calls, [
    [
      "chatroom_vote_poll_v1",
      {
        p_workspace_id: W,
        p_conversation_id: C,
        p_message_id: MID,
        p_choice: 2,
        p_expected_choice: 1,
      },
    ],
  ]);
  await assert.rejects(
    setChatroomVote(
      api({ ...response, conversationId: B }),
      W,
      C,
      MID,
      A,
      2,
      1,
    ),
  );
  await assert.rejects(
    setChatroomVote(api({ ...response, poll: P1 }), W, C, MID, A, 2, 1),
  );
});

test("one batch deduplicates sequence hints and rejects unrelated results", async () => {
  const calls = [];
  const update = { messageId: MID, sequence: 1, poll: P2 };
  assert.deepEqual(
    await readChatroomPolls(
      api({ workspaceId: W, conversationId: C, items: [update] }, calls),
      W,
      C,
      [1, 1],
    ),
    [update],
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1].p_sequences, [1]);
  await assert.rejects(
    readChatroomPolls(
      api({
        workspaceId: W,
        conversationId: C,
        items: [{ ...update, sequence: 2 }],
      }),
      W,
      C,
      [1],
    ),
  );
  await assert.rejects(
    readChatroomPolls(
      api({ workspaceId: W, conversationId: C, items: [] }),
      W,
      C,
      Array.from({ length: 201 }, (_, i) => i + 1),
    ),
  );
});

test("older history cannot overwrite new vote state; ordinary/deleted messages untouched", () => {
  assert.deepEqual(preserveNewerPoll(message(P2), message(P1)).poll, P2);
  const ordinary = { ...message(), id: B, poll: undefined };
  let initial = [message(P1), ordinary];
  let next = applyPollUpdates(initial, [
    { messageId: MID, sequence: 1, poll: P2 },
  ]);
  assert.equal(next[0].poll.version, 2);
  assert.equal(next[1], ordinary);
  assert.equal(
    applyPollUpdates(next, [{ messageId: MID, sequence: 1, poll: P1 }]),
    next,
  );
  const deleted = [{ ...message(P1), deletedAt: DATE }];
  assert.equal(
    applyPollUpdates(deleted, [{ messageId: MID, sequence: 1, poll: P2 }]),
    deleted,
  );
});

test("history projects polls; ordinary legacy messages stay compatible", async () => {
  const row = await loadChatroomMessages(
    api({
      workspaceId: W,
      conversationId: C,
      messages: [message()],
      hasMore: false,
    }),
    W,
    C,
  );
  assert.deepEqual(row.messages[0].poll, P0);
  const legacy = await loadChatroomMessages(
    api({
      workspaceId: W,
      conversationId: C,
      messages: [{ ...message(), poll: undefined }],
      hasMore: false,
    }),
    W,
    C,
  );
  assert.ok(!("poll" in legacy.messages[0]));
  const participant = (id) => ({
    id,
    name: "Contact",
    lastReadSequence: 0,
    lastDeliveredSequence: 0,
  });
  const base = {
    id: C,
    kind: "group",
    title: "Group",
    displayName: "Group",
    participants: [participant(A), participant(B), participant(MID)],
    lastMessage: null,
    lastMessageAt: null,
    unreadCount: 0,
    createdAt: DATE,
  };
  const group = (
    await loadChatroomConversations(
      api({
        workspaceId: W,
        conversations: [{ ...base, pollSupported: true }],
      }),
      W,
    )
  )[0];
  assert.equal(group.pollSupported, true);
  const legacyGroup = (
    await loadChatroomConversations(
      api({ workspaceId: W, conversations: [base] }),
      W,
    )
  )[0];
  assert.equal(legacyGroup.pollSupported, undefined);
  const direct = (
    await loadChatroomConversations(
      api({
        workspaceId: W,
        conversations: [
          {
            ...base,
            kind: "direct",
            participants: base.participants.slice(0, 2),
            pollSupported: true,
          },
        ],
      }),
      W,
    )
  )[0];
  assert.equal(direct.pollSupported, undefined);
});

test("search preserves poll marker for an excerpt without changing normal results", async () => {
  const result = {
    workspaceId: W,
    conversationId: C,
    hasMore: false,
    messages: [
      {
        id: MID,
        sequence: 2,
        senderName: "Alpha",
        body: "Question excerpt",
        createdAt: DATE,
        isPoll: true,
      },
      {
        id: B,
        sequence: 1,
        senderName: "Bravo",
        body: "Ordinary question",
        createdAt: DATE,
      },
    ],
  };
  const { messages } = await searchMessages(api(result), W, C, "question");
  assert.equal(messages[0].isPoll, true);
  assert.equal(messages[1].isPoll, undefined);
});
