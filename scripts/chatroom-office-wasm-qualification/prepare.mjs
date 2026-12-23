import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, copyFile, readdir, stat, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gunzipSync, gzipSync, inflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const output = resolve(process.argv[2] || '');
assert.ok(process.argv[2], 'A disposable output directory is required');
await mkdir(output, { recursive: true });
assert.equal((await readdir(output)).length, 0, 'Output must be empty');
const pin = JSON.parse(await readFile(join(here, 'upstream.json'), 'utf8'));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const gitHash = (bytes) => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
const raw = 'https://raw.githubusercontent.com/' + pin.upstream + '/' + pin.commit + '/';
const release = 'https://github.com/' + pin.upstream + '/releases/download/' + pin.release + '/';
const site = join(output, 'APSYNTRACRM', 'wasm-qualification');
await mkdir(join(site, 'bin'), { recursive: true });

async function download(url, destination) {
  await mkdir(dirname(destination), { recursive: true });
  execFileSync('curl', ['--fail', '--silent', '--show-error', '--location', '--retry', '2',
    '--connect-timeout', '15', '--max-time', '180', '--proto', '=https', '--proto-redir', '=https',
    '--output', destination, url], { stdio: 'inherit' });
  return readFile(destination);
}

for (const [name, expected] of pin.source) {
  const bytes = await download(raw + name, join(site, name));
  assert.equal(gitHash(bytes), expected, 'Source identity: ' + name);
}
const entries = {};
const chunkSize = 16 * 1024 * 1024;
const mime = { 'soffice.js': 'text/javascript', 'soffice.wasm': 'application/wasm',
  'soffice.data.js.metadata': 'application/json' };
async function packageAsset(name, original, compressed, bytes) {
  const parts = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const part = bytes.subarray(offset, offset + chunkSize);
    const partName = name + '.part-' + parts.length;
    await writeFile(join(site, 'bin', partName), part);
    parts.push({ name: partName, bytes: part.length, sha256: hash(part) });
  }
  const virtualName = compressed ? name.slice(0, -3) : name;
  entries[virtualName] = { compressed, mime: mime[virtualName] || 'application/octet-stream',
    bytes: original.length, sha256: hash(original), parts };
  return parts.length;
}
const originals = new Map();
for (const [name, size, expected] of pin.assets) {
  const temporary = join(output, '..', 'download-' + name);
  const bytes = await download(release + name, temporary);
  assert.equal(bytes.length, size, name + ' size');
  assert.equal(hash(bytes), expected, name + ' SHA-256');
  const compressed = name.endsWith('.gz');
  const virtualName = compressed ? name.slice(0, -3) : name;
  const original = compressed ? gunzipSync(bytes) : bytes;
  originals.set(virtualName, original);
  const parts = await packageAsset(name, original, compressed, bytes);
  console.log('PINNED', name, size, 'decoded', original.length, 'parts', parts);
}

// build-6 separates runtime files into a lazy archive, but the pinned standalone
// engine does not install its lazy filesystem loader. Restore the complete image
// from the already verified assets before serving it to the unmodified engine.
const metadataName = 'soffice.data.js.metadata';
const metadata = JSON.parse(originals.get(metadataName).toString('utf8'));
const eager = originals.get('soffice.data');
const lazy = originals.get('soffice.lazy');
assert.equal(metadata.remote_package_size, eager.length);
assert.equal(lazy.subarray(0, 4).toString('ascii'), 'LAZY');
const indexLength = lazy.readUInt32LE(4);
const payloadStart = 8 + indexLength;
assert.ok(payloadStart <= lazy.length);
const index = JSON.parse(lazy.subarray(8, payloadStart).toString('utf8'));
assert.ok(Array.isArray(index) && index.length > 0);
const names = new Set();
let eagerEnd = 0;
for (const file of metadata.files) {
  assert.ok(typeof file.filename === 'string' && !names.has(file.filename));
  assert.equal(file.start, eagerEnd);
  assert.ok(Number.isSafeInteger(file.end) && file.end >= file.start && file.end <= eager.length);
  names.add(file.filename);
  eagerEnd = file.end;
}
assert.equal(eagerEnd, eager.length);
const dataParts = [eager];
let offset = eager.length;
let archiveOffset = 0;
for (const { p, o, n, s } of index) {
  assert.ok(typeof p === 'string' && p.startsWith('/') && !names.has(p));
  assert.ok([o, n, s].every(Number.isSafeInteger) && n > 0 && s >= 0);
  assert.equal(o, archiveOffset);
  assert.ok(payloadStart + o + n <= lazy.length);
  const data = inflateRawSync(lazy.subarray(payloadStart + o, payloadStart + o + n),
    { maxOutputLength: Math.max(s, 1) });
  assert.equal(data.length, s, 'Lazy file length: ' + p);
  metadata.files.push({ filename: p, start: offset, end: offset + data.length });
  names.add(p);
  dataParts.push(data);
  offset += data.length;
  archiveOffset += n;
}
assert.equal(payloadStart + archiveOffset, lazy.length);
assert.ok(names.has('/instdir/share/liblangtag/language-subtag-registry.xml'),
  'Missing language registry after reconstruction');
const restored = Buffer.concat(dataParts);
assert.equal(restored.length, offset);
metadata.remote_package_size = restored.length;
const restoredMetadata = Buffer.from(JSON.stringify(metadata));
for (const name of ['soffice.data', metadataName, 'soffice.lazy']) {
  for (const part of entries[name].parts) await unlink(join(site, 'bin', part.name));
  delete entries[name];
}
for (const [name, bytes] of [['soffice.data', restored], [metadataName, restoredMetadata]]) {
  const parts = await packageAsset(name + '.gz', bytes, true, gzipSync(bytes, { level: 9 }));
  console.log('RESTORED', name, 'bytes', bytes.length, 'parts', parts, 'SHA-256', hash(bytes));
}
console.log('RESTORED_FILES', JSON.stringify({ eager: names.size - index.length, lazy: index.length, total: names.size }));
await writeFile(join(site, 'bin', 'manifest.json'), JSON.stringify(entries, null, 2));
// Small glue and metadata may be shipped directly. Cooperative about:blank
// iframe realms can issue synchronous XHR outside the service worker's control.
// Serve the verified glue as an ordinary static file, never as a virtual path.
for (const name of ['soffice.js', 'soffice.data.js.metadata']) {
  const entry = entries[name];
  const parts = await Promise.all(entry.parts.map((part) => readFile(join(site, 'bin', part.name))));
  const bytes = gunzipSync(Buffer.concat(parts));
  assert.equal(hash(bytes), entry.sha256);
  await writeFile(join(site, 'bin', name), bytes);
}
await copyFile(join(here, 'scoped-assets.js'), join(site, 'scoped-assets.js'));
await writeFile(join(site, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Disposable WASM qualification</title>');
let count = 0, largest = 0, total = 0;
async function inspect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await inspect(file);
    else {
      assert.ok(entry.isFile(), 'Unexpected non-file');
      const size = (await stat(file)).size;
      assert.ok(size <= 25 * 1024 * 1024, 'Cloudflare file exceeds 25 MiB: ' + file);
      count++; largest = Math.max(largest, size); total += size;
    }
  }
}
await inspect(output);
assert.ok(count <= 20000);
console.log('ASSET_LIMITS', JSON.stringify({ count, largest, total }));
