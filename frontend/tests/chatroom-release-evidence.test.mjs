import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chatroomAssets, verifyChatroomHosted } from '../../scripts/inventory-release-evidence.mjs';

const directory = 'APSYNTRACRM/frontend/apps/Chatroom/ui/generated/';
const paths = [
  'APSYNTRACRM/frontend/chatroom-host.js',
  directory + 'chatroom-react-host.js',
  directory + 'chatroom-react-host.css',
  directory + 'chatroom-legacy-office-content.js',
  directory + 'chatroom-legacy-office-notices.txt',
];
const manifest = {
  files: paths.map(path => ({
    path,
    bytes: Buffer.byteLength(path),
    sha256: createHash('sha256').update(path).digest('hex'),
  })),
};
const request = async url => new Response(decodeURIComponent(url.pathname.slice(1)));

test('all five deployed Chatroom assets must match exact release fingerprints', async () => {
  assert.equal(chatroomAssets(manifest).length, 5);
  assert.equal(await verifyChatroomHosted(manifest, 'https://example.invalid', request), 5);
});

test('missing worker or license notice cannot be silently omitted', async () => {
  for (const missing of paths.slice(-2)) {
    const incomplete = { files: manifest.files.filter(file => file.path !== missing) };
    await assert.rejects(verifyChatroomHosted(incomplete, 'https://example.invalid', request), /Missing Chatroom release asset/);
  }
});

test('same-sized worker corruption fails hosted SHA-256 verification', async () => {
  await assert.rejects(verifyChatroomHosted(manifest, 'https://example.invalid', async url => {
    const path = decodeURIComponent(url.pathname.slice(1));
    return new Response(path === paths[3] ? 'X' + path.slice(1) : path);
  }), /Hosted SHA-256 mismatch/);
});

test('missing deployed asset fails hosted verification', async () => {
  await assert.rejects(verifyChatroomHosted(manifest, 'https://example.invalid', async url => {
    const path = decodeURIComponent(url.pathname.slice(1));
    return path === paths[4] ? new Response('', {status: 404}) : new Response(path);
  }), /Hosted response/);
});
