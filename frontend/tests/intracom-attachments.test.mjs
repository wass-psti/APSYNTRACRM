import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createIntracomAttachmentClient,
  INTRACOM_ATTACHMENT_BUCKET,
  INTRACOM_ATTACHMENT_MAX_BYTES,
  isPreviewableAttachment,
  validateAttachmentFile,
} from "../apps/Intracom/attachments.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from "../workspace-identity.js";

const userId = "00000000-0000-4000-8000-000000000011";
const threadId = "00000000-0000-4000-8000-000000000101";
const attachmentId = "00000000-0000-4000-8000-000000000301";

function makeAuth() {
  return {
    isSignedIn: true,
    userId,
    async token() {
      return "signed-test-token";
    },
  };
}

function storageFixture(initial = new Map()) {
  const objects = new Map(initial);
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, method: options.method, headers: options.headers });
    const pathname = new URL(url).pathname;
    const marker = "/" + INTRACOM_ATTACHMENT_BUCKET + "/";
    const offset = pathname.indexOf(marker);
    assert.notEqual(offset, -1);
    const objectPath = decodeURIComponent(
      pathname.slice(offset + marker.length),
    );
    if (options.method === "POST") {
      if (objects.has(objectPath)) {
        return new Response("already exists", { status: 409 });
      }
      objects.set(objectPath, Buffer.from(await options.body.arrayBuffer()));
      return new Response("{}", { status: 200 });
    }
    const bytes = objects.get(objectPath);
    if (!bytes) return new Response("missing", { status: 404 });
    return new Response(bytes, { status: 200 });
  };
  return { objects, calls, fetchImpl };
}

function client(fixture, auth = makeAuth()) {
  return createIntracomAttachmentClient({
    auth,
    workspaceId,
    baseUrl: "https://supabase.example",
    apiKey: "test-publishable-key",
    fetchImpl: fixture.fetchImpl,
  });
}

function file(
  name = "proof.pdf",
  type = "application/pdf",
  bytes = [0, 1, 2, 255],
) {
  return new File([new Uint8Array(bytes)], name, { type });
}

test("uploads real file bytes, verifies the stored copy and returns native attachment metadata", async () => {
  const fixture = storageFixture();
  const service = client(fixture);
  const source = file();
  const result = await service.upload(threadId, source, attachmentId);
  assert.equal(result.attachmentId, attachmentId);
  assert.equal(result.fileName, "proof.pdf");
  assert.equal(result.contentType, "application/pdf");
  assert.equal(result.sizeBytes, source.size);
  assert.match(result.sha256, /^[0-9a-f]{64}$/);
  assert.equal(
    result.objectPath,
    [workspaceId, threadId, userId, attachmentId].join("/"),
  );
  assert.deepEqual(
    fixture.calls.map((call) => call.method),
    ["POST", "GET"],
  );
  assert.equal(fixture.objects.get(result.objectPath).byteLength, source.size);
  assert.equal(
    fixture.calls[0].headers.Authorization,
    "Bearer signed-test-token",
  );
});

test("recovers a lost upload response only when the existing object has identical bytes", async () => {
  const source = file("retry.pdf", "application/pdf", [5, 6, 7, 8]);
  const path = [workspaceId, threadId, userId, attachmentId].join("/");
  const fixture = storageFixture(new Map([[path, Buffer.from([5, 6, 7, 8])]]));
  const result = await client(fixture).upload(threadId, source, attachmentId);
  assert.equal(result.fileName, "retry.pdf");
  assert.deepEqual(
    fixture.calls.map((call) => call.method),
    ["POST", "GET", "GET"],
  );
});

test("does not reuse an existing object when retry bytes differ", async () => {
  const path = [workspaceId, threadId, userId, attachmentId].join("/");
  const fixture = storageFixture(new Map([[path, Buffer.from([9, 9, 9])]]));
  await assert.rejects(
    client(fixture).upload(
      threadId,
      file("retry.pdf", "application/pdf", [1, 2, 3]),
      attachmentId,
    ),
    /does not match the original file/,
  );
});

test("downloads the original bytes and verifies both size and SHA-256", async () => {
  const fixture = storageFixture();
  const service = client(fixture);
  const source = file("original.pdf", "application/pdf", [12, 0, 34, 255, 56]);
  const uploaded = await service.upload(threadId, source, attachmentId);
  const attachment = {
    id: attachmentId,
    uploaderId: userId,
    fileName: uploaded.fileName,
    contentType: uploaded.contentType,
    sizeBytes: uploaded.sizeBytes,
    sha256: uploaded.sha256,
    objectPath: uploaded.objectPath,
  };
  const downloaded = await service.download(threadId, attachment);
  assert.deepEqual(
    Buffer.from(await downloaded.arrayBuffer()),
    Buffer.from(await source.arrayBuffer()),
  );
  assert.equal(downloaded.type, "application/pdf");
});

test("rejects corrupted bytes and attachment paths that do not match the saved identity", async () => {
  const fixture = storageFixture();
  const service = client(fixture);
  const source = file("original.pdf", "application/pdf", [2, 4, 6]);
  const uploaded = await service.upload(threadId, source, attachmentId);
  const attachment = {
    id: attachmentId,
    uploaderId: userId,
    fileName: uploaded.fileName,
    contentType: uploaded.contentType,
    sizeBytes: uploaded.sizeBytes,
    sha256: uploaded.sha256,
    objectPath: uploaded.objectPath,
  };
  fixture.objects.set(uploaded.objectPath, Buffer.from([2, 4, 7]));
  await assert.rejects(
    service.download(threadId, attachment),
    /checksum verification failed/,
  );
  await assert.rejects(
    service.download(threadId, { ...attachment, objectPath: "another/path" }),
    /metadata is invalid/,
  );
});

test("rejects invalid files and keeps quick view limited to PDF and supported raster images", () => {
  assert.throws(
    () =>
      validateAttachmentFile({
        name: "too-large.bin",
        type: "application/octet-stream",
        size: INTRACOM_ATTACHMENT_MAX_BYTES + 1,
        arrayBuffer: async () => new ArrayBuffer(0),
      }),
    /20 MB or smaller/,
  );
  assert.throws(
    () =>
      validateAttachmentFile({
        name: "../unsafe.pdf",
        type: "application/pdf",
        size: 1,
        arrayBuffer: async () => new ArrayBuffer(1),
      }),
    /file name is invalid/,
  );
  assert.equal(isPreviewableAttachment("application/pdf"), true);
  assert.equal(isPreviewableAttachment("image/png"), true);
  assert.equal(isPreviewableAttachment("image/svg+xml"), false);
  assert.equal(isPreviewableAttachment("application/vnd.ms-excel"), false);
});

test("stops transfers when the signed CRM account changes", async () => {
  const fixture = storageFixture();
  const auth = makeAuth();
  auth.token = async () => {
    auth.userId = "00000000-0000-4000-8000-000000000099";
    return "old-account-token";
  };
  await assert.rejects(
    client(fixture, auth).upload(threadId, file(), attachmentId),
    /CRM session changed/,
  );
  assert.equal(fixture.calls.length, 0);
});

test("the native portal mounts the real attachment panel and registers uploads through its signed repository", () => {
  const source = readFileSync(
    new URL("../apps/Intracom/ui/NativePortal.js", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /import \{ AttachmentPanel \} from "\.\/AttachmentPanel\.js"/,
  );
  assert.match(source, /createIntracomAttachmentClient/);
  assert.match(source, /attachmentClient\.upload/);
  assert.match(source, /mutate\("attach", record, commandThread/);
  assert.match(source, /typeof auth\?\.token === "function"/);
  assert.match(
    source,
    /canUpload:\s*Boolean\(attachmentClient\)\s*&&\s*can\("attach"\)/,
  );
  assert.match(source, /detail\.attachments\?\.length \|\| can\("attach"\)/);
});
