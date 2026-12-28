import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { sharedReactRuntimePlugin } from "./react-shared-runtime-plugin.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/FundTracker/react-ui/generated");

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
  esbuild: { jsx: "automatic", jsxImportSource: "react" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    lib: {
      entry: resolve(
        root,
        "frontend/apps/FundTracker/react-ui/dashboard-mount.tsx",
      ),
      formats: ["es"],
      fileName: "fund-tracker-react-dashboard",
    },
    outDir: output,
    emptyOutDir: false,
    cssCodeSplit: false,
    minify: "oxc",
    sourcemap: false,
    target: "es2022",
    rolldownOptions: { output: { codeSplitting: false } },
  },
});

const bundle = readFileSync(
  resolve(output, "fund-tracker-react-dashboard.js"),
  "utf8",
);
for (const marker of [
  "mountFundTrackerReactExecutiveDashboard",
  "data-frt-react-executive",
  "Request Status Pipeline",
  "Top 5 Expense Categories",
  "Liquidation aging",
  "mountFundTrackerReactRegistry",
  "mountFundTrackerReactFilters",
  "data-frt-react-registry",
  "data-frt-react-filters",
  "mountFundTrackerReactDetail",
  "data-frt-detail-root",
  "Activity Timeline",
  "mountFundTrackerReactManual",
  "mountFundTrackerReactOpex",
  "data-frt-react-manual",
  "data-frt-react-opex",
  "Risk-Aware IC Matrix",
  "mountFundTrackerReactOverview",
  "data-frt-react-overview",
  "Fund Release Tracker",
]) {
  assert.ok(
    bundle.includes(marker),
    "Missing React dashboard contract: " + marker,
  );
}
assert.doesNotMatch(bundle, /data-frt-qr-file|data-frt-wizard-step/);
assert.doesNotMatch(bundle, /from ["']solid-js["']/);
assert.doesNotMatch(bundle, /\bprocess\s*\.\s*env\b/);

console.log(
  JSON.stringify({
    bundle: "fund-tracker-react-dashboard.js",
    bytes: Buffer.byteLength(bundle),
    framework: "React",
  }),
);
