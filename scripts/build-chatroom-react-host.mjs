import assert from "node:assert/strict";
import { readFileSync, copyFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/Chatroom/ui/generated");

await build({
  configFile: false,
  root,
  base: "./",
  logLevel: "warn",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    lib: {
      entry: resolve(root, "frontend/apps/Chatroom/ui/mount.ts"),
      formats: ["es"],
      fileName: "chatroom-react-host",
    },
    outDir: output,
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: "oxc",
    sourcemap: false,
    target: "es2022",
    rolldownOptions: {
      output: {
        codeSplitting: false,
      },
    },
  },
});

// Package pinned, unmodified decoder modules separately. They are loaded only
// by the same-origin image worker; no CSP changes or CDN scripts are required.
const require = createRequire(import.meta.url);
const utifRoot = dirname(require.resolve("utif"));
const pakoRoot = dirname(
  createRequire(require.resolve("utif")).resolve("pako/package.json"),
);
for (const [source, destination] of [
  [resolve(utifRoot, "UTIF.js"), "chatroom-utif-decoder.js"],
  [resolve(pakoRoot, "dist/pako_inflate.min.js"), "chatroom-pako-inflate.js"],
])
  copyFileSync(source, resolve(output, destination));
const notices = [
  "UTIF 3.1.0 (MIT): https://github.com/photopea/UTIF.js",
  readFileSync(resolve(utifRoot, "LICENSE"), "utf8"),
  "pako 1.0.11: https://github.com/nodeca/pako",
  readFileSync(resolve(pakoRoot, "LICENSE"), "utf8"),
];
writeFileSync(
  resolve(output, "chatroom-image-decoder-notices.txt"),
  notices.join("\n\n"),
);

const bundlePath = resolve(output, "chatroom-react-host.js");
const stylesheetPath = resolve(output, "chatroom-react-host.css");
const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(stylesheetPath, "utf8");

assert.match(bundle, /mountChatroomReactHost/);
assert.doesNotMatch(
  bundle,
  /\bprocess\s*\.\s*env\b/,
  "The browser bundle must not retain Node.js process.env references.",
);
assert.doesNotMatch(
  bundle,
  /\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/,
  "The production bundle must not contain unresolved React imports.",
);
assert.match(stylesheet, /\.chatroom-root/);
assert.match(stylesheet, /\.chatroom-mobile-nav/);

console.log(
  JSON.stringify({
    bundle: "frontend/apps/Chatroom/ui/generated/chatroom-react-host.js",
    stylesheet: "frontend/apps/Chatroom/ui/generated/chatroom-react-host.css",
    bundleBytes: Buffer.byteLength(bundle),
    stylesheetBytes: Buffer.byteLength(stylesheet),
    externalReactImports: false,
    minifier: "oxc",
    codeSplitting: false,
  }),
);
