import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "../../../frontend/apsyntra-styles.bundle.css";
import {
  SpreadsheetFormulaAuthoring,
  type FormulaAuthoringChoice,
} from "../../../frontend/board/import/ui/SpreadsheetFormulaAuthoring.tsx";
import {
  SpreadsheetDocAuthoring,
  type SpreadsheetDocDraft,
  type SpreadsheetDocReviewState,
} from "../../../frontend/board/import/ui/SpreadsheetDocAuthoring.tsx";

const headers = ["Item", "Price", "Quantity", "Result"];
const initialTypes = ["item", "number", "number", "formula"];
const columns = [
  { name: "Price", data_type: "number" },
  { name: "Quantity", data_type: "number" },
  { name: "Result", data_type: "formula" },
];
const rows = [
  { title: "A", values: { Price: 6, Quantity: 7, Result: 900 } },
  { title: "B", values: { Price: 4, Quantity: 5, Result: 500 } },
];
const theme =
  new URLSearchParams(location.search).get("theme") === "dark"
    ? "dark"
    : "light";
document.documentElement.dataset.apsMondayTheme = theme;

function Fixture() {
  const [types, setTypes] = useState(initialTypes);
  const [authoring, setAuthoring] = useState<FormulaAuthoringChoice[]>([]);
  const [formulaPlan, setFormulaPlan] = useState<unknown>(null);
  const [draft, setDraft] = useState<SpreadsheetDocDraft>({
    mode: "",
    title: "",
    source: "",
  });
  const [docReview, setDocReview] = useState<SpreadsheetDocReviewState | null>(
    null,
  );
  const [sourceKey, setSourceKey] = useState("sheet:3:4");

  return (
    <div className="aps-import-overlay">
      <div
        className="aps-import-dialog spreadsheet-board-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Local import review fixture"
      >
        <header className="aps-import-head">
          <strong>Local synthetic review</strong>
        </header>
        <main className="aps-import-body">
          <SpreadsheetFormulaAuthoring
            headers={headers}
            types={types}
            authoring={authoring}
            reviewedColumns={columns}
            reviewedRows={rows}
            onAuthoringChange={(next) => {
              setFormulaPlan(null);
              setAuthoring(next);
            }}
            onChooseLiteral={(index, type) =>
              setTypes((prior) =>
                prior.map((value, i) => (i === index ? type : value)),
              )
            }
            onReview={setFormulaPlan}
          />
          <SpreadsheetDocAuthoring
            sourceKey={sourceKey}
            sourceLabel="Report · row 3"
            draft={draft}
            review={docReview}
            onDraftChange={setDraft}
            onReviewChange={setDocReview}
          />
          <button type="button" onClick={() => setSourceKey("sheet:4:4")}>
            Next source cell (fixture)
          </button>
          <output hidden data-testid="formula-plan">
            {JSON.stringify(formulaPlan)}
          </output>
          <output hidden data-testid="doc-review">
            {JSON.stringify(docReview)}
          </output>
        </main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("app")!).render(<Fixture />);
