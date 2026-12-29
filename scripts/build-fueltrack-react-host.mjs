import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { sharedReactRuntimePlugin } from "./react-shared-runtime-plugin.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/FuelTrack/ui/generated");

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
assert.match(bundle, /ftx-page-analytics/);
// CP-FT-MONDAY-PARITY-02: the signed register is now the ftx- reference layout.
assert.match(bundle, /ftx-page-requests/);
assert.match(bundle, /ftx-page-dashboard/);
assert.match(bundle, /ftx-page-new-request/);
assert.match(bundle, /ft3-new-request-form/);
assert.match(bundle, /ft3-mode-/);
assert.match(bundle, /ftx-page-approvals/);
assert.match(bundle, /ftx-page-lightfuels/);
assert.match(bundle, /ftx-page-activity/);
assert.match(bundle, /ft3-activity-entry/);
assert.match(bundle, /data-ft3-receipt/);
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
assert.match(stylesheet, /ft3-react-app/);
assert.match(stylesheet, /ft3-activity-layout/);
assert.match(bundle, /data-app-icon/);
assert.match(bundle, /data-slot/);
assert.match(stylesheet, /--tw-/);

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
