import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import tailwindcss from "@tailwindcss/vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/CrmShell/ui/generated");

await build({
  configFile: false,
  plugins: [tailwindcss()],
  root,
  base: "./",
  logLevel: "warn",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    lib: {
      entry: resolve(root, "frontend/apps/CrmShell/ui/mount.js"),
      formats: ["es"],
      fileName: "global-search-react-host",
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

const bundlePath = resolve(output, "global-search-react-host.js");
const stylesheetPath = resolve(output, "global-search-react-host.css");
const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(stylesheetPath, "utf8");

const componentSource = readFileSync(
  resolve(root, "frontend/apps/CrmShell/ui/GlobalSearchPalette.tsx"),
  "utf8",
);
const mountSource = readFileSync(
  resolve(root, "frontend/apps/CrmShell/ui/mount.js"),
  "utf8",
);
assert.match(
  mountSource,
  /import\s+["']\.\/styles\.css["']/,
  "The React host entry point must import its palette stylesheet so Vite emits the CSS asset.",
);

assert.match(bundle, /mountGlobalSearchReactHost/);
assert.match(bundle, /mountProfileSettingsModal/);
assert.match(bundle, /mountPersonalProfileDetailsHost/);
assert.match(bundle, /data-global-search-react-ready/);
assert.match(bundle, /data-app-icon/);
assert.match(bundle, /data-slot/);
assert.doesNotMatch(componentSource, /dangerouslySetInnerHTML/);
assert.doesNotMatch(mountSource, /dangerouslySetInnerHTML/);
assert.doesNotMatch(
  bundle,
  /\b(?:from|import)\s*["'](?:react|react-dom|scheduler)(?:\/[^"']*)?["']/,
  "The production bundle must include React and contain no unresolved React imports.",
);
assert.match(stylesheet, /aps-global-search-dialog/);
assert.match(stylesheet, /aps-profile-settings-dialog/);
assert.match(stylesheet, /profile-personal-details/);
assert.match(stylesheet, /profile-notification-preferences/);
assert.match(stylesheet, /aps-global-search-option/);
assert.match(stylesheet, /--tw-/);
assert.match(stylesheet, /prefers-reduced-motion/);

console.log(
  JSON.stringify({
    bundle: "frontend/apps/CrmShell/ui/generated/global-search-react-host.js",
    stylesheet:
      "frontend/apps/CrmShell/ui/generated/global-search-react-host.css",
    bundleBytes: Buffer.byteLength(bundle),
    stylesheetBytes: Buffer.byteLength(stylesheet),
    bundleSha256: createHash("sha256").update(bundle).digest("hex"),
    stylesheetSha256: createHash("sha256").update(stylesheet).digest("hex"),
    reactBundled: true,
    codeSplitting: false,
  }),
);
