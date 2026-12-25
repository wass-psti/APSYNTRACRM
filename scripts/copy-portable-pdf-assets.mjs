import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export function copyPortablePdfAssets(pdfOutput) {
  // Use the exact same separately packaged PDF API and worker version.
  const pdfRoot = dirname(require.resolve("pdfjs-dist/package.json"));
  assert.equal(
    JSON.parse(readFileSync(resolve(pdfRoot, "package.json"), "utf8")).version,
    "6.5.438",
  );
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
}
