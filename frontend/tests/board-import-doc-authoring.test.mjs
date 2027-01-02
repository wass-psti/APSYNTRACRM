import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as docReview from "../board/import/spreadsheet-doc-review.ts";

const source = readFileSync(
  new URL("../board/import/ui/SpreadsheetDocAuthoring.tsx", import.meta.url),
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
const localRequire = (specifier) =>
  specifier === "../spreadsheet-doc-review.ts" ? docReview : require(specifier);
new Function("require", "exports", compiled.outputText)(localRequire, exports);
const {
  SpreadsheetDocAuthoring,
  prepareSpreadsheetDocReview,
  currentSpreadsheetDocReview,
} = exports;

const draft = {
  mode: "literal",
  title: "Reviewed report",
  source: "A\r\n\r\nB",
};
const base = {
  sourceKey: "sheet1:row3:column4",
  sourceLabel: "Report · row 3",
  draft,
  review: null,
  onDraftChange: () => {
    throw new Error("Rendering must not change input");
  },
  onReviewChange: () => {
    throw new Error("Rendering must not review input");
  },
};
const render = (props = base) =>
  renderToStaticMarkup(React.createElement(SpreadsheetDocAuthoring, props));
const prepare = (input = draft) =>
  prepareSpreadsheetDocReview(base.sourceKey, input);

test("Doc authoring starts with explicit source selection and no saved value", () => {
  const html = render({ ...base, draft: { mode: "", title: "", source: "" } });
  for (const label of [
    "Choose Doc source",
    "Plain text",
    "Native document JSON",
    "Skip this Doc cell",
    "Review Doc source",
  ])
    assert.ok(html.includes(label), label);
  assert.match(html, /does not create a Board or save a document/);
  assert.doesNotMatch(html, /Document title|Review complete|<textarea/);
});

test("Literal authoring retains exact input and review is a native document only", () => {
  const html = render();
  assert.match(html, /Document title/);
  assert.match(html, /Document text/);
  assert.match(html, /Reviewed report/);
  assert.match(html, /Text stays literal/);
  const result = prepare();
  assert.deepEqual(result.result, docReview.reviewAuthorSuppliedDoc(draft));
  assert.notEqual(result.draft, draft);
  const preview = render({ ...base, review: result });
  assert.match(preview, /Line endings normalized/);
  assert.match(preview, /A\n\nB/);
  assert.match(preview, /Review complete. Nothing has been saved/);
});

test("Explicit native JSON yields genuine formatted tree and a plain-text-only preview", () => {
  const tree = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Bright", marks: [{ type: "bold" }] }],
      },
    ],
  };
  const input = {
    mode: "native-json",
    title: "Native",
    source: JSON.stringify(tree),
  };
  const result = prepare(input);
  assert.deepEqual(
    result.result.content,
    docReview.reviewAuthorSuppliedDoc(input).content,
  );
  assert.equal(
    result.result.content.content[0].content[0].marks[0].type,
    "bold",
  );
  const html = render({ ...base, draft: input, review: result });
  assert.match(html, /Native document JSON/);
  assert.match(html, /Plain-text preview only/);
  assert.match(html, /Bright/);
  assert.doesNotMatch(html, /<strong>Bright<\/strong>/);
});

test("Review is visibly stale after changing mode, source, title, or worksheet identity", () => {
  const review = prepare();
  assert.equal(
    currentSpreadsheetDocReview(base.sourceKey, { ...draft }, review),
    review,
  );
  for (const changed of [
    { mode: "native-json" },
    { source: "New" },
    { title: "New title" },
  ]) {
    const input = { ...draft, ...changed };
    assert.equal(
      currentSpreadsheetDocReview(base.sourceKey, input, review),
      null,
    );
    assert.doesNotMatch(
      render({ ...base, draft: input, review }),
      /Review complete/,
    );
  }
  assert.equal(
    currentSpreadsheetDocReview("sheet2:row3:column4", draft, review),
    null,
  );
  assert.doesNotMatch(
    render({ ...base, sourceKey: "sheet2:row3:column4", review }),
    /Review complete/,
  );
});

test("Reviewed skip and blank sources show their truthful no-value outcome", () => {
  for (const input of [
    { ...draft, mode: "skip" },
    { ...draft, source: "  " },
  ]) {
    const review = prepare(input);
    assert.equal(review.result.kind, "none");
    const html = render({ ...base, draft: input, review });
    assert.match(html, /Reviewed:/);
    assert.doesNotMatch(html, /Reviewed native document/);
  }
});

test("Review preview is bounded without truncating Unicode or changing reviewed content", () => {
  const input = { ...draft, source: "x".repeat(1199) + "😀" + "tail" };
  const review = prepare(input);
  assert.equal(review.result.plainText, input.source);
  const html = render({ ...base, draft: input, review });
  assert.match(html, /Preview shortened/);
  const pre = html.match(/<pre[^>]*>(.*?)<\/pre>/s)[1];
  assert.equal(pre, "x".repeat(1199));
  assert.equal(review.result.plainText.slice(1199), "😀tail");
});

test("Explicit format validation produces an accessible error and permits corrected review", () => {
  const input = { ...draft, mode: "native-json", source: "unfinished" };
  const review = prepare(input);
  assert.equal(review.kind, "error");
  assert.match(
    render({ ...base, draft: input, review }),
    /role="alert".*Supply valid native document JSON/s,
  );
  const corrected = {
    ...input,
    source: '{"type":"doc","content":[{"type":"paragraph"}]}',
  };
  assert.doesNotMatch(
    render({ ...base, draft: corrected, review }),
    /role="alert"/,
  );
  assert.equal(prepare(corrected).result.kind, "doc");
});
