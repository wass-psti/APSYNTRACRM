/** CP-CHATROOM-01F.2B.2: inactive same-origin legacy document transport.
 * The deployment Worker must supply trusted Supabase configuration and a private
 * converter binding. This module neither provisions nor exposes that binding.
 */
export const OFFICE_PREVIEW_ROUTE = '/APSYNTRACRM/api/chatroom/office-preview';
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_METADATA_BYTES = 1024;
const FORMATS = new Set(['doc', 'xls', 'ppt', 'rtf']);
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const OBJECT_PATH = new RegExp('^' + UUID + '(?:/' + UUID + '){3}$');
const RESPONSE_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

class PreviewFailure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function failure(status, message) {
  return new PreviewFailure(status, message);
}
function reject(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...RESPONSE_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

// Bound actual streamed bytes, not just the caller's or upstream's Content-Length.
async function readBounded(body, limit, signal, error) {
  if (!body) throw error;
  const reader = body.getReader();
  const parts = [];
  let length = 0;
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  try {
    signal.throwIfAborted();
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (!value?.byteLength) continue;
      length += value.byteLength;
      if (length > limit) throw error;
      parts.push(value);
    }
    if (!length) throw error;
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.byteLength;
    }
    return bytes;
  } finally {
    signal.removeEventListener('abort', abort);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Stop awaiting even if a future provider fails to honor the passed signal.
// Provider-side process cancellation must still be certified during integration.
async function fetchWithinDeadline(start, signal) {
  signal.throwIfAborted();
  let onAbort;
  const cancelled = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    const pending = Promise.resolve().then(() => {
      signal.throwIfAborted();
      return start();
    }).then(response => {
      if (signal.aborted) {
        void response.body?.cancel().catch(() => {});
        signal.throwIfAborted();
      }
      return response;
    });
    return await Promise.race([pending, cancelled]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

function parseMetadata(bytes) {
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw failure(400, 'Invalid attachment metadata.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      typeof value.objectPath !== 'string' || !OBJECT_PATH.test(value.objectPath) ||
      !FORMATS.has(value.format) || !Number.isSafeInteger(value.sizeBytes) ||
      value.sizeBytes < 1 || value.sizeBytes > MAX_BYTES) {
    throw failure(400, 'Invalid attachment metadata.');
  }
  return value;
}

/**
 * Handle exactly the preview route, or return null for existing asset routing.
 * The private binding receives no user token, object path, filename or storage URL.
 * Storage authorization remains solely with the existing signed Storage read/RLS.
 */
export async function handleOfficePreview(request, {
  supabaseUrl, publishableKey, converter, storageFetch = fetch, timeoutMs = 45000,
} = {}) {
  if (new URL(request.url).pathname !== OFFICE_PREVIEW_ROUTE) return null;
  if (request.method !== 'POST') return reject(405, 'Use POST to prepare a preview.');
  const authorization = request.headers.get('Authorization');
  if (!authorization || !/^Bearer [^\s]+$/.test(authorization)) {
    return reject(401, 'Sign in to preview this attachment.');
  }
  if (!converter || typeof converter.fetch !== 'function' || !supabaseUrl || !publishableKey) {
    return reject(503, 'Document preview unavailable. Download the original file.');
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
  try {
    const metadata = parseMetadata(await readBounded(request.body, MAX_METADATA_BYTES, signal,
      failure(400, 'Invalid attachment metadata.')));
    const url = new URL('/storage/v1/object/authenticated/chatroom-media/' + metadata.objectPath, supabaseUrl);
    const source = await fetchWithinDeadline(() => storageFetch(url, {
      method: 'GET', redirect: 'error', cache: 'no-store', signal,
      headers: { apikey: publishableKey, Authorization: authorization },
    }), signal);
    signal.throwIfAborted();
    if (source.status !== 200) {
      void source.body?.cancel().catch(() => {});
      if (source.status === 401) throw failure(401, 'Sign in to preview this attachment.');
      if (source.status === 403 || source.status === 404) throw failure(403, 'Attachment unavailable.');
      throw failure(503, 'Attachment temporarily unavailable.');
    }
    const mismatch = failure(409, 'Attachment size does not match its saved metadata.');
    const original = await readBounded(source.body, metadata.sizeBytes, signal, mismatch);
    if (original.byteLength !== metadata.sizeBytes) throw mismatch;

    const converted = await fetchWithinDeadline(() => converter.fetch(new Request('http://chatroom-office.internal/convert/' + metadata.format, {
      method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/octet-stream' }, body: original,
    })), signal);
    signal.throwIfAborted();
    if (converted.status !== 200) {
      void converted.body?.cancel().catch(() => {});
      if ([400, 415, 422].includes(converted.status)) throw failure(422, 'Document cannot be previewed. Download the original file.');
      if (converted.status === 504) throw failure(504, 'Document preview timed out. Download the original file.');
      throw failure(503, 'Document preview unavailable. Download the original file.');
    }
    const unusable = failure(502, 'Document converter returned no usable PDF. Download the original file.');
    if (converted.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
      void converted.body?.cancel().catch(() => {});
      throw unusable;
    }
    const pdf = await readBounded(converted.body, MAX_BYTES, signal, unusable);
    const prefix = new TextDecoder().decode(pdf.subarray(0, 16));
    if (!/^%PDF-\d\.\d(?:\r|\n)/.test(prefix)) throw unusable;
    return new Response(pdf, {
      headers: { ...RESPONSE_HEADERS, 'Content-Type': 'application/pdf' },
    });
  } catch (error) {
    if (signal.aborted) return reject(504, 'Document preview cancelled or timed out. Download the original file.');
    if (error instanceof PreviewFailure) return reject(error.status, error.message);
    return reject(503, 'Document preview unavailable. Download the original file.');
  }
}
