import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { sharedReactRuntimePlugin } from "./react-shared-runtime-plugin.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/FundTracker/react-ui/generated");
await build({ configFile: false, plugins: [sharedReactRuntimePlugin({ runtimeImportPath: "../../../../vendor/react-runtime.js" })], root, base: "./", logLevel: "warn",
  esbuild: { jsx: "automatic", jsxImportSource: "react" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: { lib: { entry: resolve(root, "frontend/apps/FundTracker/react-ui/mount.tsx"), formats: ["es"], fileName: "fund-tracker-react-wizard" },
    outDir: output, emptyOutDir: false, cssCodeSplit: false, minify: "oxc", target: "es2022", rolldownOptions: { output: { codeSplitting: false } } } });
const bundle = readFileSync(resolve(output, "fund-tracker-react-wizard.js"), "utf8");
for (const marker of ["mountFundTrackerReactRequestWizard", "data-frt-po-expense", "data-frt-qr-file", "restoreExpenses"]) assert.ok(bundle.includes(marker), marker);

const css = readFileSync(resolve(output, "fund-tracker-react-wizard.css"), "utf8");
for (const marker of [".frt-wizard-modal", ".frt-wizard-scroll", ".frt-wizard-qr"]) assert.ok(css.includes(marker), "React wizard CSS missing: " + marker);
