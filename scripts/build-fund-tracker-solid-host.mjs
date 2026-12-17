import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import tailwindcss from "@tailwindcss/vite";
import solid from "vite-plugin-solid";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/FundTracker/ui/generated");

await build({
  configFile: false,
  plugins: [solid(), tailwindcss()],
  root,
  base: "./",
  logLevel: "warn",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    lib: { entry: resolve(root, "frontend/apps/FundTracker/ui/mount.tsx"), formats: ["es"], fileName: "fund-tracker-solid-host" },
    outDir: output,
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: "oxc",
    sourcemap: false,
    target: "es2022",
    rolldownOptions: { output: { codeSplitting: false } },
  },
});

const bundle = readFileSync(resolve(output, "fund-tracker-solid-host.js"), "utf8");
for (const token of ["mountFundTrackerHost","data-frt-solid-table","mountFundTrackerWizardProgress","mountFundTrackerRequestWizard","data-frt-wizard-solid","data-frt-qr-file","mountFundTrackerVoucherNavigation","data-frt-voucher-solid","data-frt-solid-approval","data-app-icon","data-slot"]) {
  assert.ok(bundle.includes(token), "Missing SolidJS presentation contract: " + token);
}
assert.doesNotMatch(bundle, /\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/);
assert.doesNotMatch(bundle, /ReactDOM|react-dom|react\/jsx-runtime/);
assert.doesNotMatch(bundle, /\bprocess\s*\.\s*env\b/);
const css = readFileSync(resolve(output, "fund-tracker-solid-host.css"), "utf8");
assert.match(css, /frt-ui-filters/);
assert.match(css, /frt-wizard-summary/);
assert.match(css, /--tw-/);
console.log(JSON.stringify({ bundle: "fund-tracker-solid-host.js", bytes: Buffer.byteLength(bundle), framework: "SolidJS" }));
