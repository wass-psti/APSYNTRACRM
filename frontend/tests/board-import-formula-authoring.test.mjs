import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as nativeFormula from "../board/columns/formula.js";
import * as formulaReview from "../board/import/import-formula-review.js";

// Compile only this dormant component in memory with the installed compiler.
// No bundle, filesystem writes, private data, or network.
const source = readFileSync(
  new URL(
    "../board/import/ui/SpreadsheetFormulaAuthoring.tsx",
    import.meta.url,
  ),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
  reportDiagnostics: true,
});
assert.deepEqual(compiled.diagnostics ?? [], []);
const require = createRequire(import.meta.url);
const exports = {};
const localRequire = (specifier) => {
  if (specifier === "../../columns/formula.js") return nativeFormula;
  if (specifier === "../import-formula-review.js") return formulaReview;
  return require(specifier);
};
new Function("require", "exports", compiled.outputText)(localRequire, exports);
const { SpreadsheetFormulaAuthoring, prepareFormulaAuthoringReview } = exports;

const headers = ["Item", "Price", "Quantity", "Plan", "Ignored", "Result"];
const types = ["item", "number", "number", "timeline", "skip", "formula"];
const authoring = [
  {
    sourceIndex: 5,
    action: "configure",
    expression: "MULTIPLY({Price}, {Quantity})",
  },
];
const base = {
  headers,
  types,
  authoring,
  onAuthoringChange: () => {},
  onChooseLiteral: () => {},
};
const render = (props) =>
  renderToStaticMarkup(React.createElement(SpreadsheetFormulaAuthoring, props));

test("Formula UI keeps ordinary scalar-only spreadsheets unchanged", () => {
  assert.equal(
    render({
      ...base,
      types: ["item", "number", "number", "timeline", "skip", "number"],
      authoring: [],
    }),
    "",
  );
});

test("Formula setup offers explicit native authoring, blank review, and literal alternatives", () => {
  const html = render({ ...base, authoring: [] });
  assert.match(html, /Choose Formula setup/);
  assert.match(html, /Write a native Formula/);
  assert.match(html, /Create an unconfigured Formula/);
  assert.match(html, /Keep Result as Text/);
  assert.match(html, /Keep Result as Number/);
  assert.match(
    html,
    /Saved spreadsheet results are not written into Formula cells/,
  );
  assert.match(html, /This review does not create or save a Board/);
});

test("Authoring shows native named and Timeline tokens and exact controlled formula", () => {
  const html = render(base);
  assert.match(html, /Formula for Result/);
  assert.match(html, /maxLength="4000"/i);
  assert.match(html, /MULTIPLY\(\{Price\}, \{Quantity\}\)/);
  assert.match(html, /aria-label="Column tokens for Result"/);
  for (const label of ["Item", "Price", "Quantity", "Plan#Start", "Plan#End"])
    assert.ok(html.includes(">" + label + "</button>"), label);
  assert.doesNotMatch(html, />Ignored<\/button>/);
  assert.doesNotMatch(html, />Result<\/button>/);
  assert.match(html, /Native functions/);
  assert.match(html, /Review Formula setup/);
});

test("An explicitly unconfigured Formula retains the author reason", () => {
  const html = render({
    ...base,
    authoring: [
      { sourceIndex: 5, action: "blank", reason: "No available native recipe" },
    ],
  });
  assert.match(html, /Reason for leaving Result unconfigured/);
  assert.match(html, /maxLength="500"/i);
  assert.match(html, /No available native recipe/);
});

test("Review yields only author recipes when literal preview input is not available", () => {
  const result = prepareFormulaAuthoringReview(base);
  assert.equal(result.preview, null);
  assert.deepEqual(result.plan.scalarTypes, [
    "item",
    "number",
    "number",
    "timeline",
    "skip",
    "skip",
  ]);
  assert.equal(result.plan.recipes[0].expression, authoring[0].expression);
});

test("Review displays genuine native results from already verified scalar rows, not cached values", () => {
  const reviewedColumns = [
    { name: "Price", data_type: "number" },
    { name: "Quantity", data_type: "number" },
    { name: "Plan", data_type: "timeline" },
    { name: "Result", data_type: "formula" },
  ];
  const reviewedRows = [
    { title: "A", values: { Price: 6, Quantity: 7, Result: 900 } },
    { title: "B", values: { Price: 4, Quantity: 5, Result: 500 } },
  ];
  const result = prepareFormulaAuthoringReview({
    ...base,
    reviewedColumns,
    reviewedRows,
  });
  assert.deepEqual(result.preview[0].rows, [
    { title: "A", value: 42 },
    { title: "B", value: 20 },
  ]);
  assert.equal(result.plan.scalarTypes[5], "skip");
  assert.doesNotMatch(
    JSON.stringify(result.plan),
    /900|500|00000000-0000-4000-8000/,
  );
});
