import React, { useEffect, useRef, useState } from "react";
import { Calculator, ChevronDown, Search } from "lucide-react";
import { FORMULA_LIMIT, FUNCTIONS } from "../../columns/formula.js";
import {
  previewFormulaImport,
  reviewFormulaImport,
} from "../import-formula-review.js";

export type FormulaAuthoringChoice =
  | { sourceIndex: number; action: "configure"; expression: string }
  | { sourceIndex: number; action: "blank"; reason: string };

type ReviewedColumn = {
  name: string;
  data_type: string;
  config?: Record<string, unknown>;
};
type ReviewedRow = { title: string; values: Record<string, unknown> };
type AuthoringInput = {
  headers: string[];
  types: string[];
  authoring: FormulaAuthoringChoice[];
  reviewedColumns?: ReviewedColumn[];
  reviewedRows?: ReviewedRow[];
  members?: unknown[];
};

export function prepareFormulaAuthoringReview(input: AuthoringInput) {
  const plan = reviewFormulaImport(input);
  const preview =
    input.reviewedColumns && input.reviewedRows
      ? previewFormulaImport(
          plan,
          input.reviewedColumns,
          input.reviewedRows,
          input.members ?? [],
        )
      : null;
  return { plan, preview };
}

type Props = AuthoringInput & {
  onAuthoringChange: (authoring: FormulaAuthoringChoice[]) => void;
  onChooseLiteral: (sourceIndex: number, type: "text" | "number") => void;
  /** Only the reviewed recipe plan leaves this component, never preview values. */
  onReview?: (plan: ReturnType<typeof reviewFormulaImport>) => void;
};

type CardProps = {
  headers: string[];
  types: string[];
  sourceIndex: number;
  choice?: FormulaAuthoringChoice;
  onChoice: (choice: FormulaAuthoringChoice) => void;
  onLiteral: (type: "text" | "number") => void;
};

function FormulaRecipeCard({
  headers,
  types,
  sourceIndex,
  choice,
  onChoice,
  onLiteral,
}: CardProps) {
  const name = headers[sourceIndex];
  const expression = choice?.action === "configure" ? choice.expression : "";
  const area = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<number | null>(null);
  const [functionsOpen, setFunctionsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [insertionError, setInsertionError] = useState("");
  useEffect(() => {
    if (selection.current === null || !area.current) return;
    area.current.focus();
    area.current.setSelectionRange(selection.current, selection.current);
    selection.current = null;
  }, [expression]);

  const insert = (token: string) => {
    const start = area.current?.selectionStart ?? expression.length;
    const end = area.current?.selectionEnd ?? start;
    const next = expression.slice(0, start) + token + expression.slice(end);
    if (next.length > FORMULA_LIMIT) {
      setInsertionError("The formula would exceed 4,000 characters.");
      return;
    }
    setInsertionError("");
    selection.current = start + token.length;
    onChoice({ sourceIndex, action: "configure", expression: next });
  };

  // As in the native Formula editor, the primary item name is an available
  // token; a Timeline offers Start and End. The current target is omitted.
  const tokens = headers.flatMap((header, index) => {
    if (index === sourceIndex || types[index] === "skip") return [];
    return types[index] === "timeline"
      ? [header + "#Start", header + "#End"]
      : [header];
  });
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const functions = Object.entries(
    FUNCTIONS as Record<string, { about: string; use: string }>,
  ).filter(([key, value]) =>
    words.every((word) =>
      (key + " " + value.about).toLowerCase().includes(word),
    ),
  );

  return (
    <fieldset className="aps-import-config" data-formula-source={sourceIndex}>
      <legend>
        <Calculator size={16} aria-hidden="true" /> {name}
      </legend>
      <p className="aps-import-formula-note">
        Formula is calculated from the imported Board columns. Saved spreadsheet
        results are not written into Formula cells. Choose Text or Number to
        keep the worksheet value instead.
      </p>
      <div>
        <button type="button" onClick={() => onLiteral("text")}>
          Keep {name} as Text
        </button>
        <button type="button" onClick={() => onLiteral("number")}>
          Keep {name} as Number
        </button>
      </div>
      <label>
        Formula setup for {name}
        <select
          value={choice?.action ?? ""}
          onChange={(event) => {
            setInsertionError("");
            if (event.target.value === "configure")
              onChoice({ sourceIndex, action: "configure", expression: "" });
            else if (event.target.value === "blank")
              onChoice({ sourceIndex, action: "blank", reason: "" });
          }}
        >
          <option value="" disabled>
            Choose Formula setup
          </option>
          <option value="configure">Write a native Formula</option>
          <option value="blank">Create an unconfigured Formula</option>
        </select>
      </label>
      {choice?.action === "configure" && (
        <>
          <label>
            Formula for {name}
            <textarea
              ref={area}
              rows={4}
              maxLength={FORMULA_LIMIT}
              spellCheck={false}
              autoComplete="off"
              placeholder="MULTIPLY({Price}, {Quantity})"
              value={expression}
              onChange={(event) => {
                setInsertionError("");
                onChoice({
                  sourceIndex,
                  action: "configure",
                  expression: event.target.value,
                });
              }}
            />
          </label>
          {insertionError && <p role="alert">{insertionError}</p>}
          <p>
            Use Board column names in braces and native Formula functions. Excel
            cell addresses and workbook expressions are not translated.
          </p>
          <div role="group" aria-label={"Column tokens for " + name}>
            {tokens.map((token) => (
              <button
                type="button"
                key={token}
                onClick={() => insert("{" + token + "}")}
              >
                {token}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-expanded={functionsOpen}
            onClick={() => setFunctionsOpen((open) => !open)}
          >
            Native functions <ChevronDown size={14} aria-hidden="true" />
          </button>
          {functionsOpen && (
            <div role="group" aria-label={"Native functions for " + name}>
              <label>
                <Search size={14} aria-hidden="true" />
                Search functions for {name}
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              {functions.length ? (
                functions.map(([key, value]) => (
                  <button
                    type="button"
                    key={key}
                    title={value.about}
                    onClick={() => insert(key + "(")}
                  >
                    {key} <code>{value.use}</code>
                  </button>
                ))
              ) : (
                <p>No native function matches this search.</p>
              )}
            </div>
          )}
        </>
      )}
      {choice?.action === "blank" && (
        <label>
          Reason for leaving {name} unconfigured
          <textarea
            rows={2}
            maxLength={500}
            value={choice.reason}
            onChange={(event) =>
              onChoice({
                sourceIndex,
                action: "blank",
                reason: event.target.value,
              })
            }
          />
        </label>
      )}
    </fieldset>
  );
}

type ReviewResult = ReturnType<typeof prepareFormulaAuthoringReview>;
type PreviewSnapshot = {
  key: string;
  columns: Props["reviewedColumns"];
  rows: Props["reviewedRows"];
  members: Props["members"];
  result: ReviewResult;
};

function showValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object" && "error" in value)
    return "Check formula: " + String(value.error);
  return String(value);
}

/** Standalone authoring/review UI. Intentionally not mounted by the live wizard.
 * It does not save a Board, bind server identities or submit calculated values.
 */
export function SpreadsheetFormulaAuthoring(props: Props) {
  const [snapshot, setSnapshot] = useState<PreviewSnapshot | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const formulaIndices = props.types.flatMap((type, index) =>
    type === "formula" ? [index] : [],
  );
  const key = JSON.stringify([props.headers, props.types, props.authoring]);
  const current =
    snapshot?.key === key &&
    snapshot.columns === props.reviewedColumns &&
    snapshot.rows === props.reviewedRows &&
    snapshot.members === props.members
      ? snapshot.result
      : null;
  if (!formulaIndices.length) return null;

  const clearReview = () => {
    setSnapshot(null);
    setError(null);
  };
  const choose = (choice: FormulaAuthoringChoice) => {
    clearReview();
    props.onAuthoringChange([
      ...props.authoring.filter(
        (prior) => prior.sourceIndex !== choice.sourceIndex,
      ),
      choice,
    ]);
  };
  const literal = (sourceIndex: number, type: "text" | "number") => {
    clearReview();
    props.onAuthoringChange(
      props.authoring.filter((prior) => prior.sourceIndex !== sourceIndex),
    );
    props.onChooseLiteral(sourceIndex, type);
  };
  const review = () => {
    clearReview();
    try {
      const result = prepareFormulaAuthoringReview(props);
      props.onReview?.(result.plan);
      setSnapshot({
        key,
        columns: props.reviewedColumns,
        rows: props.reviewedRows,
        members: props.members,
        result,
      });
    } catch (problem) {
      setError({
        key,
        message:
          problem instanceof Error
            ? problem.message
            : "Review your Formula setup.",
      });
    }
  };

  return (
    <section
      className="aps-import-config"
      aria-label="Formula authoring and review"
    >
      <h2>Configure Formula columns</h2>
      <p>
        Author a single native recipe per column, or explicitly leave it
        unconfigured. This review does not create or save a Board.
      </p>
      {formulaIndices.map((sourceIndex) => (
        <FormulaRecipeCard
          key={sourceIndex + ":" + props.headers[sourceIndex]}
          headers={props.headers}
          types={props.types}
          sourceIndex={sourceIndex}
          choice={props.authoring.find(
            (choice) => choice.sourceIndex === sourceIndex,
          )}
          onChoice={choose}
          onLiteral={(type) => literal(sourceIndex, type)}
        />
      ))}
      <button type="button" className="primary" onClick={review}>
        Review Formula setup
      </button>
      {error?.key === key && (
        <p role="alert" className="aps-import-error">
          {error.message}
        </p>
      )}
      {current && (
        <div role="status" aria-live="polite">
          <p>Formula recipes reviewed. No computed values will be imported.</p>
          {current.preview === null ? (
            <p>
              Calculated preview is unavailable until literal rows are reviewed.
            </p>
          ) : (
            current.preview.map((column) => (
              <div key={column.sourceIndex}>
                <h3>{column.name}</h3>
                <p>Native calculated preview (up to three reviewed rows)</p>
                <dl>
                  {column.rows.map((row, index) => (
                    <React.Fragment key={index}>
                      <dt>{row.title}</dt>
                      <dd>{showValue(row.value)}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
