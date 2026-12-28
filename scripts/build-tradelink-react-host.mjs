import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { sharedReactRuntimePlugin } from "./react-shared-runtime-plugin.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/TradeLink/ui/generated");

await build({
  configFile: false,
  plugins: [
    tailwindcss(),
    sharedReactRuntimePlugin({
      runtimeImportPath: "../../../../vendor/react-runtime.js",
    }),
  ],
  root,
  base: "./",
  logLevel: "warn",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production")
  },
  build: {
    lib: {
      entry: resolve(root, "frontend/apps/TradeLink/ui/mount.js"),
      formats: ["es"],
      fileName: "tradelink-react-host"
    },
    outDir: output,
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: "oxc",
    sourcemap: false,
    target: "es2022",
    rolldownOptions: {
      output: {
        codeSplitting: false
      }
    }
  }
});

const bundlePath = resolve(output, "tradelink-react-host.js");
const stylesheetPath = resolve(output, "tradelink-react-host.css");
const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(stylesheetPath, "utf8");

assert.match(bundle, /mountTradeLinkReactHost/);
assert.match(bundle, /tl-react-app-root/);
assert.match(bundle, /tl-react-document-editor/);
assert.match(bundle, /data-tl-react-form/);
assert.match(bundle, /document-editor/);
assert.doesNotMatch(
  bundle,
  /\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/,
  "The production bundle must include React and contain no unresolved React imports."
);
const componentSource = readFileSync(
  resolve(root, "frontend/apps/TradeLink/ui/TradeLinkApp.js"),
  "utf8"
);
const mountSource = readFileSync(
  resolve(root, "frontend/apps/TradeLink/ui/mount.js"),
  "utf8"
);
assert.doesNotMatch(componentSource, /dangerouslySetInnerHTML/);
assert.doesNotMatch(mountSource, /dangerouslySetInnerHTML/);
assert.match(stylesheet, /tl-react-app-root/);
assert.match(stylesheet, /tl-react-document-editor/);
assert.match(stylesheet, /grid-template-columns/);
assert.match(stylesheet, /tl-records-table/);
assert.match(stylesheet, /tl-draft-list-filters/);
assert.match(stylesheet, /tl-activity-card/);
assert.match(stylesheet, /tl-analytics-kpis/);
assert.match(stylesheet, /tl-manual-search-control/);
assert.match(stylesheet, /tl-reference-totals/);
assert.match(stylesheet, /tl-ref-total-grand/);
assert.match(stylesheet, /--tl-ui-primary/);
assert.match(bundle, /tradelink-document-preview-close/);

assert.match(bundle, /data-app-icon/);
assert.match(bundle, /data-slot/);
assert.match(stylesheet, /--tw-/);

console.log(JSON.stringify({
  bundle: "frontend/apps/TradeLink/ui/generated/tradelink-react-host.js",
  stylesheet: "frontend/apps/TradeLink/ui/generated/tradelink-react-host.css",
  bundleBytes: Buffer.byteLength(bundle),
  stylesheetBytes: Buffer.byteLength(stylesheet),
  bundleSha256: createHash("sha256").update(bundle).digest("hex"),
  stylesheetSha256: createHash("sha256").update(stylesheet).digest("hex"),
  reactBundled: true,
  codeSplitting: false
}));
