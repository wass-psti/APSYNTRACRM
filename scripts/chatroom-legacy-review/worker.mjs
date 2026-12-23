// Candidate extraction only. Do not render library-generated HTML or load fonts.
import { Ream } from "reamkit";

const MAX_INPUT = 20 * 1024 * 1024;
const MAX_TEXT = 1024 * 1024;
const MAX_SECTIONS = 40;
const MAX_ROWS = 1000;
const MAX_COLUMNS = 100;
const hex = (bytes) => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");

function project(doc, format) {
  let remaining = MAX_TEXT;
  const text = value => {
    const result = String(value ?? "").slice(0, remaining);
    remaining -= result.length;
    return result;
  };
  if (format === "xls") {
    if (!doc.sheet) throw new Error("Missing spreadsheet grid");
    return doc.sheet.sheets.slice(0, MAX_SECTIONS).map((sheet, i) => {
      const rows = [];
      for (const cell of sheet.grid.cells) {
        if (!Number.isInteger(cell.row) || !Number.isInteger(cell.column) ||
            cell.row < 0 || cell.row >= MAX_ROWS || cell.column < 0 || cell.column >= MAX_COLUMNS) continue;
        const value = cell.type === "s" ? doc.sheet.sharedStrings[Number(cell.rawValue)]
          : cell.type === "inlineStr" ? cell.inlineText
          : cell.type === "b" ? (cell.rawValue === "1" ? "TRUE" : "FALSE")
          : cell.rawValue;
        rows[cell.row] ||= [];
        rows[cell.row][cell.column] = text(value);
      }
      return { title: text(sheet.name || "Sheet " + (i + 1)), paragraphs: [],
        rows: Array.from(rows, row => row ? Array.from(row, cell => cell || "") : []) };
    });
  }
  const sections = [{ title: format === "ppt" ? "Slide 1" : "Document", paragraphs: [] }];
  let current = sections[0];
  function visit(blocks, depth = 0) {
    if (depth > 32) return;
    for (const block of blocks) {
      if (remaining <= 0 || current.paragraphs.length >= MAX_ROWS) break;
      if (block.kind === "paragraph") {
        const paragraph = block.paragraph;
        if (format === "ppt" && depth === 0 && paragraph.properties.pageBreakBefore) {
          if (sections.length >= MAX_SECTIONS) return;
          current = { title: "Slide " + (sections.length + 1), paragraphs: [] };
          sections.push(current);
        }
        const value = paragraph.runs.map(run => run.text).join("").replace(/\u200b/g, "");
        if (value.trim()) current.paragraphs.push(text(value));
      } else if (block.kind === "table") {
        for (const row of block.table.rows.slice(0, MAX_ROWS)) {
          for (const cell of row.cells.slice(0, MAX_COLUMNS)) visit(cell.content, depth + 1);
        }
      } else if (block.kind === "shape") {
        visit(block.shape.text?.content || [], depth + 1);
        for (const child of block.shape.children || []) visit([{kind: "shape", shape: child.shape}], depth + 1);
      }
    }
  }
  visit(doc.flow.body);
  return sections;
}
self.onmessage = async ({data}) => {
  try {
    const {format, bytes} = data;
    if (!["doc", "xls", "ppt"].includes(format) || !bytes.length || bytes.length > MAX_INPUT)
      throw new Error("Unsupported input");
    const before = hex(await crypto.subtle.digest("SHA-256", bytes));
    const started = performance.now();
    const doc = Ream.parse(bytes);
    if (doc.format !== format) throw new Error("Format mismatch");
    const sections = project(doc, format);
    if (!sections.some(s => s.paragraphs.some(Boolean) || s.rows?.some(r => r.some(Boolean))))
      throw new Error("No readable content");
    const after = hex(await crypto.subtle.digest("SHA-256", bytes));
    postMessage({ok: true, format, sections, before, after, elapsedMs: Math.round(performance.now() - started)});
  } catch {
    postMessage({ok: false});
  }
};
