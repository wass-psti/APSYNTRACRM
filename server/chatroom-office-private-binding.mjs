// Inactive provider adapter. Deployment explicitly supplies its private image,
// Durable Object namespace, instance allocation and trusted Storage settings.
import { handleOfficePreview, OFFICE_PREVIEW_ROUTE } from './chatroom-office-preview-transport.mjs';

const PORT = 8080;
const IDLE_MS = 60_000;
const STARTUP_MS = 8_000;
const FORMATS = new Set(['/convert/doc', '/convert/xls', '/convert/ppt', '/convert/rtf']);

function unavailable(status = 503) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function withinSignal(operation, signal) {
  signal.throwIfAborted();
  let abort;
  const stopped = new Promise((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    return await Promise.race([Promise.resolve().then(() => {
      signal.throwIfAborted();
      return operation();
    }), stopped]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

// Keep provider lifecycle logic independent of the Cloudflare class for tests.
export function createPrivateOfficeBinding(container, {
  instance, wait, startupMs = STARTUP_MS,
} = {}) {
  let starting;
  async function ready(deadline) {
    if (!container || !instance || !container.images?.base) {
      throw new Error('Missing converter configuration');
    }
    deadline.throwIfAborted();
    if (!container.running) {
      container.start({ image: container.images.base, instance, enableInternet: false });
    }
    await container.setInactivityTimeout(IDLE_MS);
    deadline.throwIfAborted();
    const port = container.getTcpPort(PORT);
    while (!deadline.aborted) {
      try {
        const response = await port.fetch('http://container/health', {
          signal: AbortSignal.any([deadline, AbortSignal.timeout(1000)]),
        });
        const status = response.status;
        void response.body?.cancel().catch(() => {});
        deadline.throwIfAborted();
        if (status === 204) return port;
      } catch {
        // A starting VM may reject the health probe. Never retry conversion.
      }
      if (!deadline.aborted) await wait(100);
    }
    throw new Error('Converter readiness deadline exceeded');
  }
  return {
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (request.method !== 'POST' || !FORMATS.has(path)) return unavailable(404);
      if (request.headers.get('Content-Type') !== 'application/octet-stream') return unavailable(415);
      if (request.signal.aborted) return unavailable(504);
      try {
        // Concurrent requests share startup; cancelling one caller does not
        // cancel startup for another. No expired request reaches conversion.
        if (!starting) {
          const deadline = AbortSignal.timeout(startupMs);
          starting = withinSignal(() => ready(deadline), deadline).finally(() => { starting = undefined; });
        }
        const shared = starting;
        const port = await withinSignal(() => shared, request.signal);
        request.signal.throwIfAborted();
        const forwarded = new Request('http://container' + path, {
          method: 'POST', body: request.body, duplex: 'half',
          headers: { 'Content-Type': 'application/octet-stream' },
          signal: request.signal, redirect: 'error',
        });
        const response = await port.fetch(forwarded);
        if (request.signal.aborted) {
          void response.body?.cancel().catch(() => {});
          return unavailable(504);
        }
        return response;
      } catch {
        return unavailable(request.signal.aborted ? 504 : 503);
      }
    },
  };
}

// Asset requests keep the existing asset binding. Do not obtain the private
// instance until the signed transport has successfully read Storage.
export async function routeOfficePreview(request, env, storageFetch = fetch) {
  if (new URL(request.url).pathname !== OFFICE_PREVIEW_ROUTE) {
    return env.ASSETS.fetch(request);
  }
  const converter = env.CHATROOM_OFFICE?.getByName
    ? { fetch: (internal) => env.CHATROOM_OFFICE.getByName('office-preview').fetch(internal) }
    : undefined;
  return handleOfficePreview(request, {
    converter, storageFetch,
    supabaseUrl: env.SUPABASE_URL,
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
  });
}
