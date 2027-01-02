import React from "react";
import { FileText } from "lucide-react";
import {
  reviewAuthorSuppliedDoc,
  type DocImportReview,
} from "../spreadsheet-doc-review.ts";

export type SpreadsheetDocDraft = {
  mode: "" | "skip" | "literal" | "native-json";
  title: string;
  source: string;
};

export type SpreadsheetDocReviewState = {
  sourceKey: string;
  draft: SpreadsheetDocDraft;
} & (
  | { kind: "reviewed"; result: DocImportReview }
  | { kind: "error"; message: string }
);

/** Explicit review only. The source key describes a worksheet cell, not a
 * server identity. No IDs, network requests, or writes are allocated here. */
export function prepareSpreadsheetDocReview(
  sourceKey: string,
  draft: SpreadsheetDocDraft,
): SpreadsheetDocReviewState {
  const snapshot = { sourceKey, draft: { ...draft } };
  try {
    if (!draft.mode) throw new Error("Choose how to import this Doc.");
    return {
      ...snapshot,
      kind: "reviewed",
      result: reviewAuthorSuppliedDoc(
        draft.mode === "skip"
          ? { mode: "skip" }
          : { mode: draft.mode, title: draft.title, source: draft.source },
      ),
    };
  } catch (problem) {
    return {
      ...snapshot,
      kind: "error",
      message:
        problem instanceof Error ? problem.message : "Review this Doc source.",
    };
  }
}

export function currentSpreadsheetDocReview(
  sourceKey: string,
  draft: SpreadsheetDocDraft,
  review: SpreadsheetDocReviewState | null,
): SpreadsheetDocReviewState | null {
  return review?.sourceKey === sourceKey &&
    review.draft.mode === draft.mode &&
    review.draft.title === draft.title &&
    review.draft.source === draft.source
    ? review
    : null;
}

type Props = {
  sourceKey: string;
  sourceLabel: string;
  draft: SpreadsheetDocDraft;
  review: SpreadsheetDocReviewState | null;
  onDraftChange: (draft: SpreadsheetDocDraft) => void;
  onReviewChange: (review: SpreadsheetDocReviewState | null) => void;
};

const PREVIEW_LIMIT = 1200;

function docPreview(text: string) {
  const last = text.charCodeAt(PREVIEW_LIMIT - 1);
  const end =
    last >= 0xd800 && last <= 0xdbff ? PREVIEW_LIMIT - 1 : PREVIEW_LIMIT;
  return { text: text.slice(0, end), truncated: text.length > end };
}

/** Dormant, controlled source-cell authoring card. The caller owns the
 * draft and review. The live import wizard does not mount this component. */
export function SpreadsheetDocAuthoring(props: Props) {
  const { draft, sourceKey, sourceLabel } = props;
  const current = currentSpreadsheetDocReview(sourceKey, draft, props.review);
  const change = (patch: Partial<SpreadsheetDocDraft>) => {
    props.onReviewChange(null);
    props.onDraftChange({ ...draft, ...patch });
  };
  const reviewed = current?.kind === "reviewed" ? current.result : null;
  const preview =
    reviewed?.kind === "doc" ? docPreview(reviewed.plainText) : null;

  return (
    <fieldset className="aps-import-config">
      <legend>
        <FileText size={16} aria-hidden="true" /> Doc: {sourceLabel}
      </legend>
      <p>
        Review explicit document content for this spreadsheet cell. This step
        does not create a Board or save a document.
      </p>
      <label>
        Doc source for {sourceLabel}
        <select
          value={draft.mode}
          onChange={(event) => {
            const mode = event.target.value;
            if (mode === "skip" || mode === "literal" || mode === "native-json")
              change({ mode });
          }}
        >
          <option value="" disabled>
            Choose Doc source
          </option>
          <option value="literal">Plain text</option>
          <option value="native-json">Native document JSON</option>
          <option value="skip">Skip this Doc cell</option>
        </select>
      </label>
      {(draft.mode === "literal" || draft.mode === "native-json") && (
        <>
          <label>
            Document title
            <input
              value={draft.title}
              maxLength={480}
              onChange={(event) => change({ title: event.target.value })}
              placeholder="Up to 240 characters"
            />
          </label>
          <label>
            {draft.mode === "literal"
              ? "Document text"
              : "Native document JSON"}
            <textarea
              rows={6}
              value={draft.source}
              spellCheck={draft.mode === "literal"}
              onChange={(event) => change({ source: event.target.value })}
            />
          </label>
          <p>
            {draft.mode === "literal"
              ? "Text stays literal. URLs and spreadsheet file names are not imported as attachments."
              : "Use the existing native document structure. Image and mention references require separate review."}
          </p>
        </>
      )}
      {draft.mode === "skip" && <p>This cell will not create a Doc value.</p>}
      <button
        type="button"
        className="primary"
        onClick={() =>
          props.onReviewChange(prepareSpreadsheetDocReview(sourceKey, draft))
        }
      >
        Review Doc source
      </button>
      {current?.kind === "error" && (
        <p role="alert" className="aps-import-error">
          {current.message}
        </p>
      )}
      {reviewed?.kind === "none" && (
        <p role="status">
          {reviewed.reason === "skip"
            ? "Reviewed: this Doc cell is skipped."
            : "Reviewed: blank source; no Doc value will be created."}
        </p>
      )}
      {reviewed?.kind === "doc" && preview && (
        <div role="status" aria-live="polite">
          <h3>{reviewed.title}</h3>
          <p>
            Reviewed native document (
            {reviewed.utf8Bytes.toLocaleString("en-US")} UTF-8 bytes)
          </p>
          {reviewed.lineEndingsNormalized && (
            <p>Line endings normalized to native paragraph breaks.</p>
          )}
          <p>
            Plain-text preview only. Native formatting remains in the reviewed
            document.
          </p>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {preview.text || "Empty document"}
          </pre>
          {preview.truncated && (
            <p>Preview shortened; the reviewed source is unchanged.</p>
          )}
          <p>Review complete. Nothing has been saved.</p>
        </div>
      )}
    </fieldset>
  );
}
