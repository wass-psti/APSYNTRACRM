/**
 * Build the public GitHub Pages artifact from the same explicit browser-runtime
 * allowlist used by the Cloudflare release packager.
 *
 * The private repository root is never published. Only .cloudflare-build/APSYNTRACRM
 * is copied to the Pages artifact root, preserving the existing project-site URL.
 */
import assert from 'node:assert/strict';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const cloudflarePackage = join(root, 'scripts/package-cloudflare-assets.mjs');
const source = join(root, '.cloudflare-build/APSYNTRACRM');
const output = join(root, '.github-pages-build');

execFileSync(process.execPath, [cloudflarePackage], {
  cwd: root,
  stdio: 'inherit',
});

assert.ok(existsSync(join(source, 'index.html')), 'Missing packaged frontend entry point');
assert.ok(existsSync(join(source, 'paseo/index.html')), 'Missing packaged Paseo entry point');

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(source, output, { recursive: true, dereference: false });
writeFileSync(join(output, '.nojekyll'), '');

const required = [
  'index.html',
  '404.html',
  'service-worker.js',
  'frontend/app.js',
  'frontend/config.js',
  'frontend/vendor/supabase-auth.js',
  'frontend/vendor/frt-pdf-engine.js',
  'paseo/index.html',
  'paseo/pages-redirect.js',
  'paseo/pages-restore.js',
];
for (const path of required) {
  assert.ok(existsSync(join(output, path)), 'Missing public runtime asset: ' + path);
}

const forbidden = [
  'supabase',
  'scripts',
  'docs',
  'package.json',
  'package-lock.json',
  'wrangler.jsonc',
  'vite.config.js',
  'eslint.config.js',
  'frontend/apps/Paseo/source',
  'frontend/tests',
];
for (const path of forbidden) {
  assert.ok(!existsSync(join(output, path)), 'Private development path entered Pages artifact: ' + path);
}

const rootFiles = new Set(['index.html', '404.html', 'service-worker.js', '.nojekyll']);
let files = 0;
let bytes = 0;

function inspect(directory, prefix = '') {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relative = prefix ? prefix + '/' + entry.name : entry.name;
    const absolute = join(directory, entry.name);
    const stat = lstatSync(absolute);
    assert.ok(!stat.isSymbolicLink(), 'Symbolic links are not allowed in the Pages artifact: ' + relative);

    if (stat.isDirectory()) {
      assert.ok(relative === 'frontend' || relative.startsWith('frontend/') ||
        relative === 'paseo' || relative.startsWith('paseo/'),
      'Unexpected directory in Pages artifact: ' + relative);
      inspect(absolute, relative);
      continue;
    }

    assert.ok(rootFiles.has(relative) || relative.startsWith('frontend/') || relative.startsWith('paseo/'),
      'Unexpected file in Pages artifact: ' + relative);
    assert.ok(!/(^|\/)(tests|fixtures)(\/|$)/.test(relative), 'Test fixture must not be published: ' + relative);
    assert.ok(!/\.(test|spec)\.[^/]+$/.test(relative), 'Test file must not be published: ' + relative);
    files += 1;
    bytes += stat.size;
  }
}

inspect(output);
assert.ok(files > 0, 'Pages artifact is empty');
console.log(JSON.stringify({
  files,
  bytes,
  output: '.github-pages-build',
  source: '.cloudflare-build/APSYNTRACRM',
  privateRepositoryRootPublished: false,
}));
