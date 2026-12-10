import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/FuelTrack/ui/generated");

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
      entry: resolve(root, "frontend/apps/FuelTrack/ui/mount.ts"),
      formats: ["es"],
      fileName: "fueltrack-react-host",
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

const bundlePath = resolve(output, "fueltrack-react-host.js");
const stylesheetPath = resolve(output, "fueltrack-react-host.css");
const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(stylesheetPath, "utf8");

assert.match(bundle, /mountFuelTrackReactHost/);
assert.match(bundle, /ft3-react-app/);
assert.match(bundle, /ft3-dashboard-view/);
assert.match(bundle, /ft3-analytics-v2/);
assert.match(bundle, /ft3-request-workspace/);
assert.match(bundle, /ft3-new-request-form/);
assert.match(bundle, /ft3-mode-container/);
assert.match(bundle, /data-fueltrack-react-root/);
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
assert.match(stylesheet, /ft3-react-host/);

console.log(
  JSON.stringify({
    bundle: "frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.js",
    stylesheet: "frontend/apps/FuelTrack/ui/generated/fueltrack-react-host.css",
    bundleBytes: Buffer.byteLength(bundle),
    stylesheetBytes: Buffer.byteLength(stylesheet),
    externalReactImports: false,
    minifier: "oxc",
    codeSplitting: false,
  }),
);
