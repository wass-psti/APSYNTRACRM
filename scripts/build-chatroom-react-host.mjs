import tailwindcss from "@tailwindcss/vite";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  readFileSync,
  copyFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "frontend/apps/Chatroom/ui/generated");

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
      entry: resolve(root, "frontend/apps/Chatroom/ui/mount.ts"),
      formats: ["es"],
      fileName: "chatroom-react-host",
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

// Build the same extraction worker used by the legacy qualification fixture.
await build({
  configFile: false,
  root,
  base: "./",
  logLevel: "warn",
  build: {
    lib: {
      entry: resolve(root, "scripts/chatroom-legacy-review/worker.mjs"),
      formats: ["es"],
      fileName: () => "chatroom-legacy-office-content.js",
    },
    outDir: output,
    emptyOutDir: false,
    minify: "oxc",
    sourcemap: false,
    target: "es2022",
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const legacyPackages = [
  "reamkit",
  "reamkit/node_modules/fflate",
  "@nodable/entities",
  "anynum",
  "fast-xml-builder",
  "fast-xml-parser",
  "is-unsafe",
  "path-expression-matcher",
  "strnum",
  "xml-naming",
];
const legacyNotices = legacyPackages.map((name) => {
  const directory = resolve(root, "node_modules", name);
  const pkg = JSON.parse(
    readFileSync(resolve(directory, "package.json"), "utf8"),
  );
  const license = readdirSync(directory).find((file) =>
    /^licen[cs]e(?:\..*)?$/i.test(file),
  );
  const upstream =
    name === "@nodable/entities" && pkg.version === "3.1.0"
      ? resolve(
          root,
          "third_party/chatroom-legacy/nodable-entities-3.1.0-LICENSE.txt",
        )
      : null;
  assert.ok(license || upstream, "Missing license for " + name);
  const source = license ? resolve(directory, license) : upstream;
  return pkg.name + " " + pkg.version + "\n" + readFileSync(source, "utf8");
});
writeFileSync(
  resolve(output, "chatroom-legacy-office-notices.txt"),
  legacyNotices.join("\n\n"),
);
const legacyBytes = readFileSync(
  resolve(output, "chatroom-legacy-office-content.js"),
).length;
assert.ok(legacyBytes <= 25 * 1024 * 1024);
console.log("CP_CHATROOM_LEGACY_WORKER_BYTES", legacyBytes);

// Package pinned, unmodified decoder modules separately. They are loaded only
// by the same-origin image worker; no CSP changes or CDN scripts are required.
const require = createRequire(import.meta.url);
// Use the exact same separately packaged PDF API and worker version.
const pdfRoot = dirname(require.resolve("pdfjs-dist/package.json"));
assert.equal(
  JSON.parse(readFileSync(resolve(pdfRoot, "package.json"), "utf8")).version,
  "6.5.438",
);
const pdfOutput = resolve(output, "pdfjs");
mkdirSync(pdfOutput, { recursive: true });
for (const name of ["pdf.mjs", "pdf.worker.mjs"])
  copyFileSync(
    resolve(pdfRoot, "legacy/build", name),
    resolve(pdfOutput, name),
  );
copyFileSync(resolve(pdfRoot, "LICENSE"), resolve(pdfOutput, "LICENSE"));
for (const directory of ["cmaps", "standard_fonts", "iccs"]) {
  mkdirSync(resolve(pdfOutput, directory), { recursive: true });
  for (const entry of readdirSync(resolve(pdfRoot, directory), {
    withFileTypes: true,
  })) {
    assert.ok(
      entry.isFile() && !entry.isSymbolicLink(),
      "Unexpected PDF resource",
    );
    copyFileSync(
      resolve(pdfRoot, directory, entry.name),
      resolve(pdfOutput, directory, entry.name),
    );
  }
}
const utifRoot = dirname(require.resolve("utif"));
const pakoRoot = dirname(
  createRequire(require.resolve("utif")).resolve("pako/package.json"),
);
for (const [source, destination] of [
  [resolve(utifRoot, "UTIF.js"), "chatroom-utif-decoder.js"],
  [resolve(pakoRoot, "dist/pako_inflate.min.js"), "chatroom-pako-inflate.js"],
])
  copyFileSync(source, resolve(output, destination));
const heifRoot = resolve(root, "third_party/chatroom-heif");
const heifManifest = JSON.parse(
  readFileSync(resolve(heifRoot, "manifest.json"), "utf8"),
);
assert.equal(heifManifest.libheif, "1.23.7");
assert.equal(heifManifest.libde265, "1.1.3");
for (const name of [
  "libheif.mjs",
  "libheif-1.23.7.tar.gz",
  "libde265-1.1.3.tar.gz",
]) {
  const bytes = readFileSync(resolve(heifRoot, name));
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    heifManifest.sha256[name],
    "HEIF decoder provenance mismatch: " + name,
  );
}
copyFileSync(
  resolve(heifRoot, "libheif.mjs"),
  resolve(output, "chatroom-heif-decoder.js"),
);
const notices = [
  "libheif 1.23.7 and libde265 1.1.3 (LGPL-3.0). Independently replaceable module; exact corresponding source archives, build recipe, manifest and licenses: https://github.com/wass-psti/APSYNTRACRM/tree/main/third_party/chatroom-heif",
  readFileSync(resolve(heifRoot, "libheif-COPYING.txt"), "utf8"),
  readFileSync(resolve(heifRoot, "libde265-COPYING.txt"), "utf8"),
  "UTIF 3.1.0 (MIT): https://github.com/photopea/UTIF.js",
  readFileSync(resolve(utifRoot, "LICENSE"), "utf8"),
  "pako 1.0.11: https://github.com/nodeca/pako",
  readFileSync(resolve(pakoRoot, "LICENSE"), "utf8"),
];
writeFileSync(
  resolve(output, "chatroom-image-decoder-notices.txt"),
  notices.join("\n\n"),
);

const bundlePath = resolve(output, "chatroom-react-host.js");
const stylesheetPath = resolve(output, "chatroom-react-host.css");
const bundle = readFileSync(bundlePath, "utf8");
const stylesheet = readFileSync(stylesheetPath, "utf8");

assert.match(bundle, /mountChatroomReactHost/);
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
assert.match(stylesheet, /\.chatroom-root/);
assert.match(stylesheet, /\.chatroom-mobile-nav/);

console.log(
  JSON.stringify({
    bundle: "frontend/apps/Chatroom/ui/generated/chatroom-react-host.js",
    stylesheet: "frontend/apps/Chatroom/ui/generated/chatroom-react-host.css",
    bundleBytes: Buffer.byteLength(bundle),
    stylesheetBytes: Buffer.byteLength(stylesheet),
    externalReactImports: false,
    minifier: "oxc",
    codeSplitting: false,
  }),
);
