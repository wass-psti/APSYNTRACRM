import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../../config.js";
import {
  WORK_MANAGEMENT_WORKSPACE_ID,
  isWorkspaceId,
} from "../../workspace-identity.js";

export const INTRACOM_ATTACHMENT_BUCKET = "intracom-attachments";
export const INTRACOM_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

const previewImageTypes = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function validFileName(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 250 &&
    value !== "." &&
    value !== ".." &&
    !/[\u0000-\u001f\u007f/\\]/.test(value)
  );
}

function validContentType(value) {
  return (
    typeof value === "string" &&
    value === value.toLowerCase() &&
    /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(value)
  );
}

export function validateAttachmentFile(file) {
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new Error("Choose a file to attach.");
  }
  if (!validFileName(file.name)) {
    throw new Error("The file name is invalid.");
  }
  if (
    !Number.isSafeInteger(file.size) ||
    file.size < 0 ||
    file.size > INTRACOM_ATTACHMENT_MAX_BYTES
  ) {
    throw new Error("Each attachment must be 20 MB or smaller.");
  }

  const contentType = String(file.type || "application/octet-stream")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!validContentType(contentType)) {
    throw new Error("The file type could not be identified.");
  }

  return {
    fileName: file.name,
    contentType,
    sizeBytes: file.size,
  };
}

export function isPreviewableAttachment(contentType) {
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  return type === "application/pdf" || previewImageTypes.has(type);
}

async function sha256Hex(bytes) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("This browser cannot verify file integrity.");
  }
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
}

function sameBytes(left, right) {
  if (left.byteLength !== right.byteLength) return false;
  const a = new Uint8Array(left);
  const b = new Uint8Array(right);
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
}

function validateAttachmentMetadata(attachment, workspaceId, threadId) {
  if (!attachment || typeof attachment !== "object") return false;
  if (
    !isWorkspaceId(attachment.id) ||
    !isWorkspaceId(attachment.uploaderId) ||
    !validFileName(attachment.fileName) ||
    !validContentType(attachment.contentType) ||
    !Number.isSafeInteger(attachment.sizeBytes) ||
    attachment.sizeBytes < 0 ||
    attachment.sizeBytes > INTRACOM_ATTACHMENT_MAX_BYTES ||
    !/^[0-9a-f]{64}$/.test(attachment.sha256 || "")
  ) {
    return false;
  }
  return (
    attachment.objectPath ===
    [
      workspaceId,
      threadId,
      attachment.uploaderId,
      attachment.id,
    ].join("/")
  );
}

export function createIntracomAttachmentClient({
  auth,
  workspaceId,
  baseUrl = SUPABASE_URL,
  apiKey = SUPABASE_PUBLISHABLE_KEY,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (
    workspaceId !== WORK_MANAGEMENT_WORKSPACE_ID ||
    !auth?.isSignedIn ||
    !isWorkspaceId(auth.userId) ||
    typeof auth.token !== "function" ||
    typeof baseUrl !== "string" ||
    !baseUrl ||
    typeof apiKey !== "string" ||
    !apiKey ||
    typeof fetchImpl !== "function"
  ) {
    throw new Error("INTRACOM attachments require the signed Work Management session.");
  }

  const storageUrl = baseUrl.replace(/\/+$/, "");
  const actorId = auth.userId;

  async function signedTransfer(path, method, body, contentType) {
    if (!auth.isSignedIn || auth.userId !== actorId) {
      throw new Error("CRM session changed.");
    }
    const token = await auth.token();
    if (!token || !auth.isSignedIn || auth.userId !== actorId) {
      throw new Error("CRM session changed.");
    }
    const encodedPath = path
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
    const url =
      storageUrl +
      "/storage/v1/object/" +
      (method === "GET" ? "authenticated/" : "") +
      INTRACOM_ATTACHMENT_BUCKET +
      "/" +
      encodedPath;
    const response = await fetchImpl(url, {
      method,
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      headers: {
        apikey: apiKey,
        Authorization: "Bearer " + token,
        ...(contentType
          ? { "Content-Type": contentType, "x-upsert": "false" }
          : {}),
      },
      ...(body ? { body } : {}),
    });
    if (!auth.isSignedIn || auth.userId !== actorId) {
      throw new Error("CRM session changed.");
    }
    if (!response.ok) {
      const error = new Error(
        "INTRACOM file transfer failed (HTTP " + response.status + ").",
      );
      error.status = response.status;
      throw error;
    }
    return response;
  }

  async function upload(threadId, file, attachmentId) {
    if (!isWorkspaceId(threadId) || !isWorkspaceId(attachmentId)) {
      throw new Error("The discussion or attachment identifier is invalid.");
    }
    const metadata = validateAttachmentFile(file);
    const sourceBytes = await file.arrayBuffer();
    const checksum = await sha256Hex(sourceBytes);
    const objectPath = [workspaceId, threadId, actorId, attachmentId].join("/");

    try {
      await signedTransfer(objectPath, "POST", file, metadata.contentType);
    } catch (uploadError) {
      // A response can be lost after Storage commits. Reuse only identical bytes.
      let existingBytes;
      try {
        const existing = await signedTransfer(objectPath, "GET");
        existingBytes = await existing.arrayBuffer();
      } catch {
        throw uploadError;
      }
      if (!sameBytes(sourceBytes, existingBytes)) {
        throw new Error("Attachment retry does not match the original file.");
      }
    }

    const verified = await signedTransfer(objectPath, "GET");
    const storedBytes = await verified.arrayBuffer();
    if (
      !sameBytes(sourceBytes, storedBytes) ||
      (await sha256Hex(storedBytes)) !== checksum
    ) {
      throw new Error("Uploaded attachment failed integrity verification.");
    }

    return {
      attachmentId,
      fileName: metadata.fileName,
      contentType: metadata.contentType,
      sizeBytes: metadata.sizeBytes,
      sha256: checksum,
      objectPath,
    };
  }

  async function download(threadId, attachment) {
    if (
      !isWorkspaceId(threadId) ||
      !validateAttachmentMetadata(attachment, workspaceId, threadId)
    ) {
      throw new Error("The saved attachment metadata is invalid.");
    }
    const response = await signedTransfer(attachment.objectPath, "GET");
    const bytes = await response.arrayBuffer();
    if (!auth.isSignedIn || auth.userId !== actorId) {
      throw new Error("CRM session changed.");
    }
    if (bytes.byteLength !== attachment.sizeBytes) {
      throw new Error("Attachment size does not match its saved metadata.");
    }
    if ((await sha256Hex(bytes)) !== attachment.sha256) {
      throw new Error("Attachment checksum verification failed.");
    }
    return new Blob([bytes], { type: attachment.contentType });
  }

  return Object.freeze({ upload, download });
}
