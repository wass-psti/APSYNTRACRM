import test from "node:test";
import assert from "node:assert/strict";
import {
  INTRACOM_ATTACHMENT_MAX_BYTES,
  intracomAttachmentPath,
  intracomSha256,
  validateIntracomAttachment,
} from "../apps/Intracom/attachments.js";
import { createIntracomRepository } from "../apps/Intracom/native-repository.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from "../workspace-identity.js";

const userId = "00000000-0000-4000-8000-000000000011";
const threadId = "00000000-0000-4000-8000-000000000101";
const attachmentId = "00000000-0000-4000-8000-000000000501";
const path = intracomAttachmentPath(workspaceId, threadId, userId, attachmentId);

function attachment(overrides = {}) {
  return {
    id: attachmentId,
    threadId,
    uploadedBy: userId,
    fileName: "specification.pdf",
    contentType: "application/pdf",
    sizeBytes: 5,
    sha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    objectPath: path,
    createdAt: "2026-12-10T08:00:00.000Z",
    ...overrides,
  };
}

function envelope(contract, fields = {}) {
  return { contract, workspaceId, ...fields };
}

function file(value = "hello", name = "note.txt", type = "text/plain") {
  return new File([value], name, { type });
}

test("INTRACOM attachment contract validates file names, MIME and 20 MiB size", () => {
  assert.deepEqual(validateIntracomAttachment(file()), {
    fileName: "note.txt",
    contentType: "text/plain",
    sizeBytes: 5,
  });
  assert.equal(INTRACOM_ATTACHMENT_MAX_BYTES, 20 * 1024 * 1024);
  assert.deepEqual(
    validateIntracomAttachment(file("bytes", "unknown.bin", "")),
    {
      fileName: "unknown.bin",
      contentType: "application/octet-stream",
      sizeBytes: 5,
    },
  );
  assert.throws(() => validateIntracomAttachment(file("", "empty.txt")), /nonempty/);
  assert.throws(() => validateIntracomAttachment(file("x", "../unsafe.txt")), /filename/);
  assert.throws(
    () =>
      validateIntracomAttachment({
        name: "large.bin",
        type: "application/octet-stream",
        size: INTRACOM_ATTACHMENT_MAX_BYTES + 1,
        arrayBuffer: async () => new ArrayBuffer(0),
      }),
    /20 MiB/,
  );
});

test("attachment object paths are canonical and bound to one workspace, thread and uploader", () => {
  assert.equal(
    path,
    [
      workspaceId,
      threadId,
      userId,
      attachmentId,
    ].join("/"),
  );
  assert.throws(
    () => intracomAttachmentPath(workspaceId, "bad", userId, attachmentId),
    /scope/,
  );
});

test("SHA-256 is calculated over the exact original file bytes", async () => {
  assert.equal(
    await intracomSha256(file()),
    "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
  );
});

test("repository lists only well-formed attachment metadata from the signed RPC", async () => {
  const calls = [];
  const auth = { isSignedIn: true, userId };
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return envelope("intracom-attachment-list-v1", {
        threadId,
        attachments: [attachment()],
      });
    },
  };
  const repository = createIntracomRepository({ auth, api, workspaceId });
  const result = await repository.listAttachments(threadId);
  assert.equal(result.length, 1);
  assert.equal(result[0].fileName, "specification.pdf");
  assert.deepEqual(calls, [
    {
      name: "intracom_attachment_list_v1",
      args: { p_workspace_id: workspaceId, p_thread_id: threadId },
    },
  ]);
  const invalid = createIntracomRepository({
    auth,
    api: {
      async rpc() {
        return envelope("intracom-attachment-list-v1", {
          threadId,
          attachments: [attachment({ objectPath: "wrong/path" })],
        });
      },
    },
    workspaceId,
  });
  await assert.rejects(invalid.listAttachments(threadId), /storage path/);
});

test("repository uploads a file, registers its checksum and returns the committed metadata", async () => {
  const previousXHR = globalThis.XMLHttpRequest;
  const previousFetch = globalThis.fetch;
  const calls = [];
  class FakeXHR {
    constructor() {
      this.upload = {};
      this.status = 200;
    }
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader(name, value) {
      this.headers ??= {};
      this.headers[name] = value;
    }
    send(body) {
      this.body = body;
      this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 5 });
      this.onload();
    }
  }
  globalThis.XMLHttpRequest = FakeXHR;
  globalThis.fetch = async () => {
    throw new Error("No fallback fetch expected");
  };
  const auth = { isSignedIn: true, userId, async token() { return "signed-token"; } };
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return envelope("intracom-attachment-register-v1", {
        attachment: attachment({
          fileName: args.p_file_name,
          contentType: args.p_content_type,
          sizeBytes: args.p_size_bytes,
          sha256: args.p_sha256,
          objectPath: args.p_object_path,
        }),
      });
    },
  };
  try {
    const repository = createIntracomRepository({ auth, api, workspaceId });
    const progress = [];
    const result = await repository.uploadAttachment(
      threadId,
      attachmentId,
      file(),
      (value) => progress.push(value),
    );
    assert.equal(result.id, attachmentId);
    assert.equal(result.sha256, attachment().sha256);
    assert.equal(progress.at(-1), 100);
    assert.equal(calls[0].name, "intracom_attachment_register_v1");
    assert.equal(calls[0].args.p_object_path, path);
    assert.equal(calls[0].args.p_sha256, attachment().sha256);
  } finally {
    globalThis.XMLHttpRequest = previousXHR;
    globalThis.fetch = previousFetch;
  }
});

test("repository download verifies original size and SHA-256 before returning bytes", async () => {
  const previousFetch = globalThis.fetch;
  const auth = { isSignedIn: true, userId, async token() { return "signed-token"; } };
  globalThis.fetch = async () => new Response("hello", { status: 200 });
  try {
    const repository = createIntracomRepository({
      auth,
      api: { async rpc() { throw new Error("Unexpected RPC"); } },
      workspaceId,
    });
    const result = await repository.downloadAttachment(attachment());
    assert.equal(await result.text(), "hello");
    globalThis.fetch = async () => new Response("other", { status: 200 });
    await assert.rejects(repository.downloadAttachment(attachment()), /size|checksum/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("repository refuses attachment operations after the signed session changes", async () => {
  const auth = { isSignedIn: true, userId };
  const repository = createIntracomRepository({
    auth,
    api: { async rpc() { throw new Error("Unexpected RPC"); } },
    workspaceId,
  });
  auth.isSignedIn = false;
  await assert.rejects(repository.listAttachments(threadId), /session changed/);
});
