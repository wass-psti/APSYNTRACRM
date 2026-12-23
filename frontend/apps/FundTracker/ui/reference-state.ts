import { createSignal } from "solid-js";

/** Presentation-only state that outlives a register reload (never financial data). */
const [filtersOpen, setFiltersOpen] = createSignal(false);
export { filtersOpen, setFiltersOpen };

const csvCell = (value: unknown) => {
  const text = String(value ?? "");
  // Neutralise spreadsheet formulas in user-entered names.
  return '"' + (/^[=+\-@\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""') + '"';
};

export function downloadCsv(fileName: string, rows: unknown[][]) {
  const blob = new Blob(["\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const today = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
};
