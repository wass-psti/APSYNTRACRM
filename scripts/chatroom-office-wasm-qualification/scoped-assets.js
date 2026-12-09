// Disposable, path-scoped worker. Never registered by the CRM or deployed.
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
const base = new URL('bin/', self.registration.scope);
let manifest;
const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
async function serve(name) {
  manifest ||= fetch(new URL('manifest.json', base)).then((response) => {
    if (!response.ok) throw new Error('Manifest unavailable');
    return response.json();
  });
  const entry = (await manifest)[name];
  if (!entry) return new Response('Not found', { status: 404 });
  const pieces = [];
  for (const part of entry.parts) {
    const response = await fetch(new URL(part.name, base));
    if (!response.ok) throw new Error('Part unavailable');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== part.bytes || hex(await crypto.subtle.digest('SHA-256', bytes)) !== part.sha256)
      throw new Error('Part integrity failure');
    pieces.push(bytes);
  }
  let stream = new Blob(pieces).stream();
  if (entry.compressed) stream = stream.pipeThrough(new DecompressionStream('gzip'));
  const decoded = await new Response(stream).arrayBuffer();
  if (decoded.byteLength !== entry.bytes || hex(await crypto.subtle.digest('SHA-256', decoded)) !== entry.sha256)
    throw new Error('Decoded asset integrity failure');
  return new Response(decoded, { headers: { 'Content-Type': entry.mime, 'Cache-Control': 'no-store' } });
}
const names = new Set(['soffice.js', 'soffice.wasm', 'soffice.data', 'soffice.data.js.metadata', 'soffice.lazy']);
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
  const name = url.pathname.slice(base.pathname.length);
  if (names.has(name)) event.respondWith(serve(name).catch(() => new Response('Runtime integrity or retrieval failure', { status: 502 })));
});
