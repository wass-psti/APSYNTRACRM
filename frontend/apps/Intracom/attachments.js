import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../../config.js";
import { isWorkspaceId } from "../../workspace-identity.js";

export const INTRACOM_ATTACHMENT_BUCKET = "intracom-attachments";
export const INTRACOM_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function requireSession(auth, actor) {
  requireValue(
    auth?.isSignedIn === true && auth.userId === actor,
    "INTRACOM session changed.",
  );
}

function normalizedFileName(value) {
  const name = String(value || "");
  requireValue(
    name.length > 0 &&
      name.length <= 250 &&
      name.trim() !== "" &&
      name !== "." &&
      name !== ".." &&
      !/[\\/\x00-\x1f\x7f]/.test(name),
    "Choose a file with a valid filename (1–250 characters).",
  );
  return name;
}

export function validateIntracomAttachment(file) {
  requireValue(
    file &&
      typeof file.name === "string" &&
      typeof file.size === "number" &&
      typeof file.arrayBuffer === "function",
    "Choose a valid file.",
  );
  const name = normalizedFileName(file.name);
  requireValue(
    Number.isSafeInteger(file.size) &&
      file.size > 0 &&
      file.size <= INTRACOM_ATTACHMENT_MAX_BYTES,
    "Choose a nonempty file of at most 20 MiB.",
  );
  const contentType = String(file.type || "application/octet-stream")
    .split(";")[0]
    .trim()
    .toLowerCase();
  requireValue(
    contentType.length <= 200 &&
      /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(contentType),
    "The selected file has an invalid content type.",
  );
  return { fileName: name, contentType, sizeBytes: file.size };
}

export function intracomAttachmentPath(
  workspaceId,
  threadId,
  uploadedBy,
  attachmentId,
) {
  for (const value of [workspaceId, threadId, uploadedBy, attachmentId]) {
    requireValue(isWorkspaceId(value), "Invalid INTRACOM attachment scope.");
  }
  return [workspaceId, threadId, uploadedBy, attachmentId]
    .map((value) => value.toLowerCase())
    .join("/");
}

export async function intracomSha256(blob) {
  requireValue(
    globalThis.crypto?.subtle,
    "SHA-256 file verification is unavailable in this browser.",
  );
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    await blob.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function storageUrl(path, authenticated = false) {
  const prefix = authenticated ? "authenticated/" : "";
  return (
    SUPABASE_URL +
    "/storage/v1/object/" +
    prefix +
    INTRACOM_ATTACHMENT_BUCKET +
    "/" +
    path.split("/").map(encodeURIComponent).join("/")
  );
}

async function readStorageObject(auth, actor, path, contentType) {
  requireSession(auth, actor);
  const token = await auth.token();
  requireSession(auth, actor);
  const response = await fetch(storageUrl(path, true), {
    method: "GET",
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + token,
    },
  });
  requireSession(auth, actor);
  if (!response.ok) {
    throw new Error(
      "INTRACOM attachment download failed (" + response.status + ").",
    );
  }
  return new Blob([await response.arrayBuffer()], { type: contentType });
}

function uploadStorageObject(auth, actor, path, file, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    requireSession(auth, actor);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", storageUrl(path));
    xhr.timeout = 120000;
    xhr.withCredentials = false;
    xhr.setRequestHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
    Promise.resolve()
      .then(() => auth.token())
      .then((token) => {
        requireSession(auth, actor);
        xhr.setRequestHeader("Authorization", "Bearer " + token);
        xhr.setRequestHeader("Content-Type", contentType);
        xhr.setRequestHeader("x-upsert", "false");
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && typeof onProgress === "function") {
            onProgress(
              Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100))),
            );
          }
        };
        xhr.onload = () => {
          try {
            requireSession(auth, actor);
            if (xhr.status >= 200 && xhr.status < 300) {
              onProgress?.(100);
              resolve();
            } else {
              reject(
                new Error(
                  "INTRACOM attachment upload failed (" + xhr.status + ").",
                ),
              );
            }
          } catch (error) {
            reject(error);
          }
        };
        xhr.onerror = () =>
          reject(new Error("INTRACOM attachment upload could not reach Storage."));
        xhr.ontimeout = () =>
          reject(new Error("INTRACOM attachment upload timed out."));
        xhr.onabort = () =>
          reject(new Error("INTRACOM attachment upload was cancelled."));
        xhr.send(file);
      })
      .catch(reject);
  });
}

export async function uploadIntracomAttachmentObject(
  auth,
  workspaceId,
  threadId,
  attachmentId,
  file,
  onProgress,
) {
  const actor = auth?.userId;
  requireSession(auth, actor);
  const metadata = validateIntracomAttachment(file);
  const objectPath = intracomAttachmentPath(
    workspaceId,
    threadId,
    actor,
    attachmentId,
  );
  const checksum = await intracomSha256(file);
  requireSession(auth, actor);

  try {
    await uploadStorageObject(
      auth,
      actor,
      objectPath,
      file,
      metadata.contentType,
      onProgress,
    );
  } catch (uploadError) {
    // The server may commit an upload even if the response is lost. Reuse the
    // object only when its actual bytes match this exact retry.
    try {
      const existing = await readStorageObject(
        auth,
        actor,
        objectPath,
        metadata.contentType,
      );
      if (
        existing.size !== metadata.sizeBytes ||
        (await intracomSha256(existing)) !== checksum
      ) {
        throw uploadError;
      }
    } catch {
      throw uploadError;
    }
  }

  requireSession(auth, actor);
  return {
    ...metadata,
    sha256: checksum,
    objectPath,
    attachmentId,
  };
}

export async function downloadIntracomAttachmentObject(
  auth,
  workspaceId,
  attachment,
) {
  const actor = auth?.userId;
  requireSession(auth, actor);
  const objectPath = intracomAttachmentPath(
    workspaceId,
    attachment.threadId,
    attachment.uploadedBy,
    attachment.id,
  );
  requireValue(
    attachment.objectPath === objectPath,
    "INTRACOM attachment belongs to a different thread or workspace.",
  );
  const blob = await readStorageObject(
    auth,
    actor,
    objectPath,
    attachment.contentType,
  );
  requireSession(auth, actor);
  requireValue(
    blob.size === attachment.sizeBytes,
    "Attachment size does not match its saved metadata.",
  );
  requireValue(
    (await intracomSha256(blob)) === attachment.sha256,
    "Attachment checksum does not match its saved metadata.",
  );
  return blob;
}
