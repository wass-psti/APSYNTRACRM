import assert from "node:assert/strict";
import { copyFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const outDir = resolve(root, "frontend/apps/CrmShell/ui/overview-scene/generated");

await build({
  configFile: false,
  root,
  base: "./",
  logLevel: "warn",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    lib: {
      entry: resolve(root, "frontend/apps/CrmShell/ui/overview-scene/mount.tsx"),
      formats: ["es"],
      fileName: "overview-three-host",
    },
    outDir,
    emptyOutDir: true,
    minify: "oxc",
    target: "es2022",
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const bundle = readFileSync(resolve(outDir, "overview-three-host.js"));
const gzipBytes = gzipSync(bundle).length;
assert.ok(gzipBytes <= 240_000, "Deferred Overview scene exceeds its gzip budget: " + gzipBytes);
copyFileSync(resolve(root, "node_modules/three/LICENSE"), resolve(outDir, "three-license.txt"));
console.log(JSON.stringify({ overviewScene: true, bytes: bundle.length, gzipBytes }));
