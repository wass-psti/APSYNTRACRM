import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { sharedReactRuntimePlugin } from "./react-shared-runtime-plugin.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/Intracom/ui/generated");

await build({
  configFile: false,
  plugins: [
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
      entry: resolve(root, "frontend/apps/Intracom/ui/mount.js"),
      formats: ["es"],
      fileName: "intracom-react-host",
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

const bundlePath = resolve(output, "intracom-react-host.js");
const stylesheetPath = resolve(output, "intracom-react-host.css");
const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(stylesheetPath, "utf8");

assert.match(bundle, /mountIntracomReactHost/);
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
assert.match(stylesheet, /\.ic-react-root/);
assert.match(stylesheet, /\.ic-ui-button/);
assert.match(stylesheet, /\.ic-portal__sidebar/);
assert.match(bundle, /data-ic-renderer/);
assert.match(bundle, /Native CRM data/);
assert.match(bundle, /Department Workspaces/);
assert.match(bundle, /intracom_submit_v1/);
assert.match(bundle, /Notification Inbox/);
assert.match(bundle, /You were mentioned/);
assert.match(bundle, /Morning briefing/);
assert.match(bundle, /HR & Administration/);
assert.match(bundle, /All Group Workspaces/);
assert.match(bundle, /Open live view/);
assert.match(bundle, /Presentation mode/);
assert.match(bundle, /Scheduled briefing needs attention/);
assert.doesNotMatch(bundle, /mountNativeIntracom/);
assert.match(stylesheet, /ic-thread-detail-summary/);
assert.match(stylesheet, /ic-report-summary/);
assert.match(stylesheet, /ic-notification--unread/);
assert.match(stylesheet, /ic-toolbox-row/);
assert.match(stylesheet, /ic-portal--toolbox-presentation/);

console.log(
  JSON.stringify({
    bundle: "frontend/apps/Intracom/ui/generated/intracom-react-host.js",
    stylesheet: "frontend/apps/Intracom/ui/generated/intracom-react-host.css",
    bundleBytes: Buffer.byteLength(bundle),
    stylesheetBytes: Buffer.byteLength(stylesheet),
    externalReactImports: false,
    minifier: "oxc",
    codeSplitting: false,
  }),
);
