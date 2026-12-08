import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import type { ChatroomMedia } from "./media-contract.ts";
import { isPdfDocument } from "./preview-contract.ts";

const route = "/APSYNTRACRM/api/chatroom/office-preview";
const maxBytes = 20 * 1024 * 1024;
const unavailable =
  "This format requires a compatible local preview converter. Download the original file.";
const invalidPdf =
  "Document converter returned no usable PDF. Download the original file.";
const formats = new Set(["doc", "xls", "ppt", "rtf"]);

async function readPdf(response: Response, signal: AbortSignal) {
  if (
    response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !==
      "application/pdf" ||
    !response.body
  ) {
    void response.body?.cancel().catch(() => {});
    throw new Error(invalidPdf);
  }
  const reader = response.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    signal.throwIfAborted();
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) throw new Error(invalidPdf);
      parts.push(new Uint8Array(value));
    }
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
  const pdf = new Blob(parts, { type: "application/pdf" });
  if (!(await isPdfDocument(pdf))) throw new Error(invalidPdf);
  return pdf;
}

// The original file was already retrieved through the existing media service.
// Send only its identity, size and format; the server independently reads it
// under the current signed Storage session. Never upload the original again.
export async function requestLegacyOfficePreview(
  auth: Pick<AuthClientPort, "userId" | "isSignedIn" | "token">,
  media: ChatroomMedia,
  signal: AbortSignal,
  request: typeof fetch = fetch,
) {
  const actor = auth.userId;
  const format = media.name.toLowerCase().split(".").pop() || "";
  if (media.kind !== "file" || !formats.has(format))
    throw new Error(unavailable);
  if (!actor || !auth.isSignedIn)
    throw new Error("Sign in to preview this attachment.");
  if (
    !Number.isSafeInteger(media.sizeBytes) ||
    media.sizeBytes < 1 ||
    media.sizeBytes > maxBytes
  )
    throw new Error(
      "Attachment exceeds the preview limit. Download the original file.",
    );
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(50000)]);
  function ensureCurrentSession() {
    deadline.throwIfAborted();
    if (auth.userId !== actor || !auth.isSignedIn)
      throw new Error("CRM session changed. Download the original file.");
  }
  try {
    ensureCurrentSession();
    const token = await auth.token();
    ensureCurrentSession();
    const response = await request(route, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: deadline,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        objectPath: media.objectPath,
        format,
        sizeBytes: media.sizeBytes,
      }),
    });
    try {
      ensureCurrentSession();
    } catch (error) {
      void response.body?.cancel().catch(() => {});
      throw error;
    }
    if (response.status !== 200) {
      void response.body?.cancel().catch(() => {});
      if (response.status === 401 || response.status === 403)
        throw new Error("Attachment unavailable. Download the original file.");
      if (response.status === 422)
        throw new Error("Document cannot be previewed. Download the original file.");
      if (response.status === 504)
        throw new Error("Document preview timed out. Download the original file.");
      throw new Error(unavailable);
    }
    const pdf = await readPdf(response, deadline);
    ensureCurrentSession();
    return pdf;
  } catch (error) {
    if (signal.aborted) throw new Error("Preview closed.");
    if (deadline.aborted)
      throw new Error("Document preview timed out. Download the original file.");
    if (error instanceof TypeError) throw new Error(unavailable);
    throw error;
  }
}
