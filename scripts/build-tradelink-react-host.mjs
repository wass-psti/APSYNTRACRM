import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const entry = resolve(root, "frontend/apps/TradeLink/ui/mount.js");
const outputDirectory = resolve(
  root,
  "frontend/apps/TradeLink/ui/generated"
);
const bundlePath = resolve(
  outputDirectory,
  "tradelink-react-host.js"
);
const cssPath = resolve(
  outputDirectory,
  "tradelink-react-host.css"
);

await build({
  configFile: false,
  root,
  base: "./",
  logLevel: "warn",
  build: {
    target: "es2022",
    minify: "oxc",
    sourcemap: false,
    cssCodeSplit: false,
    lib: {
      entry,
      formats: ["es"],
      fileName: "tradelink-react-host"
    },
    outDir: outputDirectory,
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  }
});

const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(cssPath, "utf8");

assert.ok(bundle.length > 0, "TradeLink React bundle must not be empty.");
assert.ok(stylesheet.length > 0, "TradeLink React stylesheet must not be empty.");
assert.match(bundle, /mountTradeLinkReactHost/);
assert.match(bundle, /data-tl-renderer/);
assert.match(bundle, /quotation-editor/);
assert.doesNotMatch(bundle, /dangerouslySetInnerHTML/);
assert.doesNotMatch(bundle, /from\s*["']react["']/,
  "React must be bundled into the standalone Cloudflare asset.");
assert.match(stylesheet, /tl-react-app-root/);
assert.match(stylesheet, /tl-react-quotation-editor/);

console.log(JSON.stringify({
  artifact: "frontend/apps/TradeLink/ui/generated/tradelink-react-host.js",
  css: "frontend/apps/TradeLink/ui/generated/tradelink-react-host.css",
  bundleBytes: Buffer.byteLength(bundle),
  cssBytes: Buffer.byteLength(stylesheet),
  bundleSha256: createHash("sha256").update(bundle).digest("hex"),
  cssSha256: createHash("sha256").update(stylesheet).digest("hex")
}));
