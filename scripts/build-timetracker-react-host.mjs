import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/TimeTracker/ui/generated");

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
      entry: resolve(root, "frontend/apps/TimeTracker/ui/mount.js"),
      formats: ["es"],
      fileName: "timetracker-react-host",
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

const bundlePath = resolve(output, "timetracker-react-host.js");
const stylesheetPath = resolve(output, "timetracker-react-host.css");
const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(stylesheetPath, "utf8");

assert.match(bundle, /mountTimeTrackerReactHost/);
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
assert.match(stylesheet, /#timetracker-react-host/);
assert.match(stylesheet, /\.tt-react-host/);
assert.match(stylesheet, /\.tt-react-overview-mount/);
assert.match(bundle, /tt-overview-command/);
assert.match(bundle, /tt-overview-filterable/);
assert.match(bundle, /data-tt-react-overview-mount/);

console.log(
  JSON.stringify({
    bundle: "frontend/apps/TimeTracker/ui/generated/timetracker-react-host.js",
    stylesheet:
      "frontend/apps/TimeTracker/ui/generated/timetracker-react-host.css",
    bundleBytes: Buffer.byteLength(bundle),
    stylesheetBytes: Buffer.byteLength(stylesheet),
    externalReactImports: false,
    minifier: "oxc",
    codeSplitting: false,
  }),
);
