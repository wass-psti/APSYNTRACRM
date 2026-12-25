import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Linter } from "eslint";
import globals from "globals";

// CP-TT-LOG-ROW-UNDEFINED-01: a misnamed variable ("row is not defined") reached
// production because these modules are not in any CI lint step. Every TimeTracker
// module must reference only names it defines, imports or gets from the browser.
const dirs = [
  "frontend",
  "frontend/apps/TimeTracker",
  "frontend/apps/TimeTracker/ui/components",
];
const files = dirs.flatMap((dir) =>
  readdirSync(dir)
    .filter(
      (name) =>
        /\.js$/.test(name) &&
        (dir !== "frontend" || name.startsWith("time-tracker-")),
    )
    .map((name) => dir + "/" + name),
);

test("TimeTracker modules reference no undefined names", () => {
  assert.ok(files.length >= 40, "found the TimeTracker modules");
  const linter = new Linter({ configType: "flat" });
  const config = [
    {
      languageOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        globals: { ...globals.browser },
      },
      rules: { "no-undef": "error" },
    },
  ];
  const problems = files.flatMap((file) =>
    linter
      .verify(readFileSync(file, "utf8"), config, { filename: file })
      .map((m) => file + ":" + m.line + " " + m.message),
  );
  assert.deepEqual(problems, []);
});
