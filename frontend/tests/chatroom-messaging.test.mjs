import test from "node:test";
import assert from "node:assert/strict";
import {
  loadChatroomMessages,
  sendChatroomMessage,
  markChatroomRead,
  loadChatroomMessageWindow,
  loadChatroomConversations,
  editChatroomMessage,
  deleteChatroomMessage,
  deleteChatroomConversation,
  changeChatroomGroupMember,
  addChatroomGroupMembers,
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

test("management responses preserve scope, tombstones and expected revisions", async () => {
  const calls = [];
  const edited = {
    ...message,
    revision: 1,
    editedAt: message.createdAt,
    body: "Changed",
  };
  const deleted = {
    ...edited,
    revision: 2,
    deletedAt: message.createdAt,
    body: "Do not display",
  };
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return {
        workspaceId: workspace,
        conversationId: conversation,
        message: name.includes("delete_message") ? deleted : edited,
        deleted: true,
        participantId: actor,
        changed: true,
      };
    },
  };
  assert.equal(
    (await editChatroomMessage(api, workspace, conversation, key, 0, "Changed"))
      .body,
    "Changed",
  );
  assert.equal(calls[0].args.p_expected_revision, 0);
  assert.equal(
    (await deleteChatroomMessage(api, workspace, conversation, key, 1)).body,
    "Message deleted",
  );
  await deleteChatroomConversation(api, workspace, conversation, 8);
  assert.equal(calls[2].args.p_expected_sequence, 8);
  assert.equal(
    await changeChatroomGroupMember(api, workspace, conversation, actor, true),
    true,
  );
  assert.equal(calls[3].args.p_add, true);
  await assert.rejects(
    editChatroomMessage(
      {
        rpc: async () => ({
          workspaceId: workspace,
          conversationId: actor,
          message: edited,
        }),
      },
      workspace,
      conversation,
      key,
      0,
      "Changed",
    ),
    /thread mismatch/,
  );
});
test("new group may retain two participants; old backend remains compatible", async () => {
  const participants = [actor, key].map((id) => ({
    id,
    name: "Member",
    lastReadSequence: 0,
    lastDeliveredSequence: 0,
  }));
  const group = {
    id: conversation,
    kind: "group",
    title: "Group",
    displayName: "Group",
    participants,
    lastMessage: null,
    lastMessageAt: null,
    createdAt: message.createdAt,
    unreadCount: 0,
    managementVersion: 1,
    canManageMembers: true,
    lastSequence: 8,
  };
  const api = {
    rpc: async () => ({ workspaceId: workspace, conversations: [group] }),
  };
  assert.equal(
    (await loadChatroomConversations(api, workspace))[0].canManageMembers,
    true,
  );
  await assert.rejects(
    loadChatroomConversations(
      {
        rpc: async () => ({
          workspaceId: workspace,
          conversations: [{ ...group, managementVersion: undefined }],
        }),
      },
      workspace,
    ),
    /participants/,
  );
});
test("refresh includes already loaded older pages and honors an authoritative history floor", async () => {
  const rows = Array.from({ length: 61 }, (_, index) => ({
    ...message,
    id: `40000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    sequence: index + 1,
    revision: 0,
  }));
  const api = {
    rpc: async (_name, args) => {
      const eligible = rows.filter(
        (row) =>
          row.sequence > 5 &&
          (args.p_before_sequence == null ||
            row.sequence < args.p_before_sequence),
      );
      return {
        workspaceId: workspace,
        conversationId: conversation,
        messages: eligible.slice(-50),
        hasMore: eligible.length > 50,
      };
    },
  };
  const page = await loadChatroomMessageWindow(
    api,
    workspace,
    conversation,
    50,
    6,
  );
  assert.equal(page.messages.length, 56);
  assert.equal(page.messages[0].sequence, 6);
  assert.equal(page.hasMore, false);
});

test("batch add sends one unique selection and validates the complete response", async () => {
  const calls = [];
  const response = {
    workspaceId: workspace,
    conversationId: conversation,
    addedParticipantIds: [actor],
    alreadyMemberIds: [key],
  };
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return response;
    },
  };
  assert.deepEqual(
    await addChatroomGroupMembers(api, workspace, conversation, [
      actor,
      key,
      actor,
    ]),
    { addedParticipantIds: [actor], alreadyMemberIds: [key] },
  );
  assert.deepEqual(calls, [
    {
      name: "chatroom_add_group_members_v1",
      args: {
        p_workspace_id: workspace,
        p_conversation_id: conversation,
        p_user_ids: [actor, key],
      },
    },
  ]);
  await assert.rejects(
    addChatroomGroupMembers(api, workspace, conversation, []),
    /Select at least/,
  );
  assert.equal(calls.length, 1);
  for (const invalid of [
    { ...response, alreadyMemberIds: [actor] },
    { ...response, alreadyMemberIds: [] },
    { ...response, conversationId: actor },
  ]) {
    await assert.rejects(
      addChatroomGroupMembers(
        { rpc: async () => invalid },
        workspace,
        conversation,
        [actor, key],
      ),
    );
  }
});

import {
  CHATROOM_MEDIA_MAX_BYTES,
  mediaObjectPath,
  parseChatroomMedia,
  validateMediaDraft,
} from "../apps/Chatroom/ui/media-contract.ts";
import {
  sendChatroomMedia,
  downloadChatroomMedia,
} from "../apps/Chatroom/ui/media-service.ts";

const mediaPath = mediaObjectPath(workspace, conversation, actor, key);
const fileDraft = {
  file: new File(["example"], "document.txt", { type: "text/plain" }),
  kind: "file",
};
const mediaMetadata = {
  kind: "file",
  name: "document.txt",
  sizeBytes: 7,
  contentType: "text/plain",
  objectPath: mediaPath,
};
const signedAuth = {
  userId: actor,
  isSignedIn: true,
  async token() {
    return "synthetic-fixture";
  },
};

test("media drafts validate filenames, size and safe inline types", () => {
  assert.equal(validateMediaDraft(fileDraft).sizeBytes, 7);
  assert.equal(
    validateMediaDraft({
      kind: "voice",
      file: new File(["voice"], "voice.webm", {
        type: "audio/webm;codecs=opus",
      }),
    }).contentType,
    "audio/webm",
  );
  assert.throws(
    () =>
      validateMediaDraft({
        kind: "image",
        file: new File(["<svg/>"], "unsafe.svg", { type: "image/svg+xml" }),
      }),
    /Choose a JPEG/,
  );
  assert.throws(
    () => validateMediaDraft({ kind: "file", file: new File([], "empty.txt") }),
    /nonempty/,
  );
  assert.throws(
    () =>
      validateMediaDraft({
        kind: "file",
        file: {
          name: "oversize.pdf",
          type: "application/pdf",
          size: CHATROOM_MEDIA_MAX_BYTES + 1,
        },
      }),
    /20 MiB/,
  );
  assert.throws(
    () => parseChatroomMedia({ ...mediaMetadata, objectPath: "../outside" }),
    /media path/,
  );
  assert.throws(
    () => parseChatroomMedia({ ...mediaMetadata, name: "../outside" }),
    /filename/,
  );
});

test("media sends preserve signed upload bytes and single message idempotency key", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return new Response("", { status: 200 });
  });
  const calls = [];
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return { replayed: false, message: { ...message, media: mediaMetadata } };
    },
  };
  const result = await sendChatroomMedia(
    api,
    signedAuth,
    workspace,
    conversation,
    key,
    fileDraft,
    "Caption",
  );
  assert.equal(result.message.media.objectPath, mediaPath);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.method, "POST");
  assert.equal(requests[0].options.headers["x-upsert"], "false");
  assert.equal(requests[0].options.body, fileDraft.file);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "chatroom_send_media_v1");
  assert.equal(calls[0].args.p_client_message_id, key);
  assert.equal(calls[0].args.p_body, "Caption");
});

test("media upload retry verifies matching bytes before finalization", async (t) => {
  const methods = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    methods.push(options.method);
    return options.method === "POST"
      ? new Response("", { status: 409 })
      : new Response("example");
  });
  const api = {
    rpc: async () => ({
      replayed: true,
      message: { ...message, media: mediaMetadata },
    }),
  };
  const result = await sendChatroomMedia(
    api,
    signedAuth,
    workspace,
    conversation,
    key,
    fileDraft,
    "",
  );
  assert.equal(result.replayed, true);
  assert.deepEqual(methods, ["POST", "GET"]);
});

test("media retry with conflicting stored bytes does not send a message", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url, options) =>
    options.method === "POST"
      ? new Response("", { status: 409 })
      : new Response("invalid"),
  );
  const api = {
    rpc: async () => {
      calls++;
      throw Error("Unexpected mutation");
    },
  };
  await assert.rejects(
    sendChatroomMedia(
      api,
      signedAuth,
      workspace,
      conversation,
      key,
      fileDraft,
      "",
    ),
    /does not match/,
  );
  assert.equal(calls, 0);
});

test("media read validates signed conversation scope, size and deleted tombstones", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response("example");
  });
  const file = await downloadChatroomMedia(
    signedAuth,
    mediaMetadata,
    workspace,
    conversation,
    actor,
  );
  assert.equal(await file.text(), "example");
  assert.equal(file.type, "text/plain");
  await assert.rejects(
    downloadChatroomMedia(signedAuth, mediaMetadata, workspace, actor, actor),
    /scope/,
  );
  assert.equal(calls, 1);
  await assert.rejects(
    downloadChatroomMedia(
      signedAuth,
      { ...mediaMetadata, sizeBytes: 6 },
      workspace,
      conversation,
      actor,
    ),
    /size/,
  );
  const api = {
    rpc: async () => ({
      workspaceId: workspace,
      conversationId: conversation,
      hasMore: false,
      messages: [
        {
          ...message,
          revision: 1,
          deletedAt: message.createdAt,
          media: mediaMetadata,
        },
      ],
    }),
  };
  assert.equal(
    (await loadChatroomMessages(api, workspace, conversation)).messages[0]
      .media,
    null,
  );
});

import {
  attachmentPreviewFormat,
  selectedImageKind,
  isPdfDocument,
  readPreviewText,
  parsePreviewCsv,
  PREVIEW_TEXT_LIMIT,
} from "../apps/Chatroom/ui/preview-contract.ts";

test("preview detection preserves the existing upload MIME contract", () => {
  for (const [name, mime] of [
    ["a.JPG", "image/jpeg"],
    ["a.jpeg", "image/jpeg"],
    ["a.png", "image/png"],
    ["a.gif", "image/gif"],
    ["a.webp", "image/webp"],
    ["a.svg", "image/svg+xml"],
    ["a.bmp", "image/bmp"],
    ["a.heic", "image/heic"],
    ["a.tiff", "image/tiff"],
  ]) {
    assert.deepEqual(
      attachmentPreviewFormat({ name, contentType: mime, kind: "file" }),
      { kind: "image", mime },
    );
  }
  assert.equal(
    selectedImageKind({ name: "a.png", type: "image/png" }),
    "image",
  );
  for (const [name, type] of [
    ["a.svg", "image/svg+xml"],
    ["a.bmp", "image/bmp"],
    ["a.heic", ""],
    ["a.tiff", "image/tiff"],
  ])
    assert.equal(selectedImageKind({ name, type }), "file");
  assert.throws(
    () => selectedImageKind({ name: "a.html", type: "text/html" }),
    /supported image/,
  );
  assert.deepEqual(
    attachmentPreviewFormat({
      name: "report.pdf",
      contentType: "application/octet-stream",
      kind: "file",
    }),
    { kind: "pdf", mime: "application/pdf" },
  );
  assert.equal(
    attachmentPreviewFormat({
      name: "a.pdf",
      contentType: "text/html",
      kind: "file",
    }).kind,
    "unsupported",
  );
  for (const name of [
    "a.docx",
    "a.xlsx",
    "a.pptx",
    "a.odt",
    "a.ods",
    "a.odp",
    "a.rtf",
    "a.doc",
    "a.xls",
    "a.ppt",
  ])
    assert.equal(
      attachmentPreviewFormat({
        name,
        contentType: "application/octet-stream",
        kind: "file",
      }).kind,
      "office",
    );
});

test("preview text, CSV and PDF detection are bounded and inert", async () => {
  assert.equal(await isPdfDocument(new Blob(["%PDF-1.7\\n"])), false);
  assert.equal(await isPdfDocument(new Blob(["%PDF-1.7\n"])), true);
  assert.equal(
    await isPdfDocument(
      new Blob(["<html>malicious</html>"], { type: "application/pdf" }),
    ),
    false,
  );
  assert.deepEqual(
    await readPreviewText(new Blob(["<script>not executable</script>"])),
    { text: "<script>not executable</script>", truncated: false },
  );
  assert.equal(
    (await readPreviewText(new Blob([new Uint8Array([255, 254, 65, 0])]))).text,
    "A",
  );
  await assert.rejects(
    readPreviewText(new Blob([new Uint8Array([65, 0, 66])])),
    /readable text/,
  );
  const long = await readPreviewText(
    new Blob(["x".repeat(PREVIEW_TEXT_LIMIT + 2)]),
  );
  assert.equal(long.text.length, PREVIEW_TEXT_LIMIT);
  assert.equal(long.truncated, true);
  assert.deepEqual(
    parsePreviewCsv(
      'A,B\r\n"hello, world","line 1\nline 2"\n"quote ""test""",=2+2',
    ).rows,
    [
      ["A", "B"],
      ["hello, world", "line 1\nline 2"],
      ['quote "test"', "=2+2"],
    ],
  );
  assert.throws(() => parsePreviewCsv('"unfinished'), /Incomplete CSV/);
  assert.equal(
    parsePreviewCsv(Array.from({ length: 1001 }, () => "a,b").join("\n"))
      .truncated,
    true,
  );
});

test("Shared media is an ordered projection of authorized loaded attachments, excluding tombstones", async () => {
  const { collectSharedAttachments, sharedAttachmentKind } =
    await import("../apps/Chatroom/ui/shared-media-panel.ts");
  const item = (id, media, deletedAt = null) => ({ id, media, deletedAt });
  const file = { kind: "file", contentType: "application/pdf", name: "a.pdf" };
  const photo = { kind: "image", contentType: "image/png", name: "b.png" };
  const video = { kind: "file", contentType: "video/mp4", name: "c.mp4" };
  const voice = { kind: "voice", contentType: "audio/webm", name: "d.webm" };
  const rows = [
    item("a", file),
    item("text", null),
    item("b", photo),
    item("c", video),
    item("d", voice),
    item("deleted", photo, "2026-12-26T00:00:00Z"),
  ];
  const result = collectSharedAttachments(rows);
  assert.deepEqual(
    result.map((row) => row.id),
    ["d", "c", "b", "a"],
  );
  assert.deepEqual(result.map(sharedAttachmentKind), [
    "voice",
    "media",
    "media",
    "files",
  ]);
  assert.deepEqual(
    rows.map((row) => row.id),
    ["a", "text", "b", "c", "d", "deleted"],
  );
  assert.deepEqual(collectSharedAttachments([]), []);
});

test("quoted replies use one explicitly source-bound v3 send without changing ordinary sends", async () => {
  const sourceId = "40000000-0000-4000-8000-000000000002";
  const reply = {
    status: "available",
    messageId: sourceId,
    sequence: 1,
    senderName: "Original sender",
    body: "Original text",
    truncated: false,
  };
  const calls = [];
  const data = { ...message, sequence: 2, reply, body: "Reply text" };
  const api = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { message: data, replayed: false, replyToMessageId: sourceId };
    },
  };
  const result = await sendChatroomMessage(
    api,
    workspace,
    conversation,
    key,
    "Reply text",
    [],
    sourceId,
  );
  assert.deepEqual(result.message.reply, reply);
  assert.deepEqual(calls, [
    {
      name: "chatroom_send_message_v3",
      args: {
        p_workspace_id: workspace,
        p_conversation_id: conversation,
        p_client_message_id: key,
        p_body: "Reply text",
        p_mentions: [],
        p_reply_to_message_id: sourceId,
      },
    },
  ]);
  await assert.rejects(
    sendChatroomMessage(
      {
        rpc: async () => ({
          message: data,
          replayed: true,
          replyToMessageId: actor,
        }),
      },
      workspace,
      conversation,
      key,
      "Reply text",
      [],
      sourceId,
    ),
    /Reply send confirmation/,
  );
});

test("quoted history handles invisible and deleted sources without exposing their text", async () => {
  const { parseChatroomReply } =
    await import("../apps/Chatroom/ui/reply-contract.ts");
  const sourceId = "40000000-0000-4000-8000-000000000002";
  assert.deepEqual(
    parseChatroomReply(
      { status: "unavailable", body: "Do not expose" },
      key,
      2,
    ),
    { status: "unavailable" },
  );
  assert.deepEqual(
    parseChatroomReply(
      {
        status: "deleted",
        messageId: sourceId,
        sequence: 1,
        body: "Do not expose",
      },
      key,
      2,
    ),
    { status: "deleted", messageId: sourceId, sequence: 1 },
  );
  assert.throws(
    () =>
      parseChatroomReply(
        { status: "deleted", messageId: sourceId, sequence: 2 },
        key,
        2,
      ),
    /Invalid Chatroom reply source/,
  );
  assert.throws(
    () =>
      parseChatroomReply(
        {
          status: "available",
          messageId: sourceId,
          sequence: 1,
          senderName: "A",
          body: "x".repeat(241),
          truncated: false,
        },
        key,
        2,
      ),
    /quote length/,
  );
  const legacy = await loadChatroomMessages(
    {
      rpc: async () => ({
        workspaceId: workspace,
        conversationId: conversation,
        hasMore: false,
        messages: [message],
      }),
    },
    workspace,
    conversation,
  );
  assert.equal(legacy.messages[0].reply, undefined);
  const activated = await loadChatroomMessages(
    {
      rpc: async () => ({
        workspaceId: workspace,
        conversationId: conversation,
        hasMore: false,
        messages: [{ ...message, reply: null }],
      }),
    },
    workspace,
    conversation,
  );
  assert.equal(activated.messages[0].reply, null);
});
