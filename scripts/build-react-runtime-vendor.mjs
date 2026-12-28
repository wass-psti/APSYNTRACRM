/**
 * Shared React 19 + ReactDOM + jsx-runtime ESM vendor bundle (HIGH-01).
 * Eliminates duplicating React 19 across 14 independently built micro-hosts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = resolve(root, 'frontend/vendor');
const entry = resolve(root, 'frontend/react/host/react-runtime-entry.js');

await build({
  configFile: false,
  root,
  base: './',
  logLevel: 'warn',
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    lib: {
      entry,
      formats: ['es'],
      fileName: () => 'react-runtime.js',
    },
    outDir,
    emptyOutDir: false,
    minify: 'oxc',
    sourcemap: false,
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: false,
      },
    },
  },
});

const outputPath = resolve(outDir, 'react-runtime.js');
const bundle = readFileSync(outputPath, 'utf8');
assert.match(bundle, /createRoot/);
assert.match(bundle, /mountReactHost/);
assert.doesNotMatch(bundle, /\bprocess\s*\.\s*env\b/);
assert.doesNotMatch(bundle, /\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/);

console.log(
  JSON.stringify({
    bundle: 'frontend/vendor/react-runtime.js',
    bytes: Buffer.byteLength(bundle),
    minifier: 'oxc',
  }),
);
