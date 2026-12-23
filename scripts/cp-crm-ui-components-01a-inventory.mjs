// A repeatable candidate index, including string templates and DOM factories.
// One row per matching source line. Runtime instances are not counted here.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { WORK_MANAGEMENT_APPLICATIONS } from "../frontend/workspace-application-ownership.js";

const sources = execFileSync(
  "git",
  [
    "ls-files",
    "-z",
    "frontend",
    "packages/wass-psti-inventory",
    "integrations/material-sourcing",
    "index.html",
  ],
  { encoding: "utf8" },
)
  .split("\0")
  .filter((file) => /\.(?:[cm]?[jt]sx?|html)$/.test(file))
  .filter(
    (file) =>
      !/(?:^|\/)(?:tests?|__tests__|vendor|generated|build|dist|mocks|node_modules|e2e|fixtures)\/|\.(?:test|spec|min)\./.test(
        file,
      ),
  );
const patterns = {
  field:
    /<(?:input|textarea|select|nativeSelect)\b|['"](?:input|select|textarea)['"]/i,
  picker:
    /combobox|listbox|autocomplete|typeahead|multi-?select|date-?picker|calendar-?(?:grid|day|input)/i,
  menu: /aria-haspopup|<summary|role=['"]menu|dropdown|<details/i,
  search:
    /type=['"]search|role=['"]search|search-?(?:bar|input|field|box)|command-?palette/i,
  choice: /radio|checkbox|aria-checked|role=['"]switch|aria-pressed/i,
  upload:
    /type=['"]file|file-?(?:input|upload|picker)|attachment-?(?:input|button)/i,
  numeric:
    /inputmode|type=['"](?:number|range)|(?:currency|percent|amount)-?input/i,
  date: /type=['"](?:time|date|month|week|datetime-local)/i,
  feedback:
    /aria-invalid|aria-errormessage|aria-live|role=['"](?:alert|status)|setCustomValidity|aria-busy/i,
  navigation:
    /aria-sort|pagination|sort-?button|filter-?(?:input|select|button)|data-(?:filter|sort|page)/i,
  form: /<form\b|type=['"](?:submit|reset)|<button\b|role=['"]button|contenteditable/i,
};
const rows = [];
for (const file of sources) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    const kinds = Object.keys(patterns).filter((k) => patterns[k].test(line));
    if (kinds.length) rows.push([file, index + 1, kinds.join("|")].join(","));
  });
}
console.error(
  JSON.stringify({
    applications: WORK_MANAGEMENT_APPLICATIONS.map((app) => app.label),
    scanned: sources.length,
    matchingFiles: new Set(rows.map((r) => r.split(",")[0])).size,
    lines: rows.length,
  }),
);
console.log(["path,line,candidate_categories", ...rows].join("\n"));
