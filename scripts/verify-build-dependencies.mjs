import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(new URL("../package.json", import.meta.url));
const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const failures = [];
for (const name of ["react", "react-dom"]) {
  try {
    const actual = require(`${name}/package.json`).version;
    const expected = manifest.dependencies[name];
    require.resolve(name === "react-dom" ? "react-dom/client" : name);
    if (actual !== expected) failures.push(`${name}: installed ${actual}, expected ${expected}`);
  } catch (error) {
    failures.push(`${name}: ${error.code ?? error.message}`);
  }
}
for (const name of ["vite"]) {
  try { require.resolve(name); }
  catch (error) { failures.push(`${name}: ${error.code ?? error.message}`); }
}
if (failures.length) {
  console.error(`[build] Missing or mismatched dependencies:\n  ${failures.join("\n  ")}\nRun npm ci --include=dev from the repository root, then retry the build. Do not externalize React.`);
  process.exit(1);
}
console.log("[build] React, React DOM and Vite dependency preflight passed.");
