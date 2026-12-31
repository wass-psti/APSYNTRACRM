import { openBoundedXmlArchive } from "../../../board/import/import-parse.js";
import { readRtfPreview } from "./rtf-preview.ts";
import { readLegacyOfficeContent } from "./legacy-office-content.ts";

export type OfficeSection = {
  title: string;
  paragraphs: string[];
  rows?: string[][];
};
type Archive = Awaited<ReturnType<typeof openBoundedXmlArchive>>;
const MAX_SECTIONS = 40;
const MAX_ROWS = 1000;
const MAX_COLUMNS = 100;
const MAX_TEXT = 1024 * 1024;

function elements(parent: Document | Element, name: string): Element[] {
  return Array.from(parent.getElementsByTagNameNS("*", name));
}
function first(parent: Document | Element, name: string) {
  return elements(parent, name)[0];
}
function plainParagraphs(parent: Document | Element, runName: string) {
  return elements(parent, "p")
    .slice(0, MAX_ROWS)
    .map((p) =>
      elements(p, runName)
        .map((t) => t.textContent || "")
        .join(""),
    );
}
function relationshipId(element: Element) {
  return (
    element.getAttribute("r:id") ||
    element.getAttributeNS(
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "id",
    ) ||
    ""
  );
}
async function relatedParts(
  archive: Archive,
  relPath: string,
  folder: string,
  relationType: string,
  items: Element[],
) {
  const rels = elements(await archive.readXml(relPath), "Relationship");
  const relations = new Map(rels.map((r) => [r.getAttribute("Id"), r]));
  return items.map((item) => {
    const relation = relations.get(relationshipId(item));
    const target = relation?.getAttribute("Target") || "";
    if (
      !relation ||
      relation.getAttribute("TargetMode") === "External" ||
      !relation.getAttribute("Type")?.endsWith("/" + relationType) ||
      /(?:\.\.|\\|:)/.test(target)
    )
      throw new Error("Unsupported document relationship.");
    const path = target.startsWith("/")
      ? target.slice(1)
      : folder + "/" + target;
    if (
      !path.startsWith(folder + "/") ||
      !path.endsWith(".xml") ||
      !archive.names.includes(path)
    )
      throw new Error("Document part is missing or unsupported.");
    return path;
  });
}
function columnNumber(address: string) {
  const letters = address.match(/^([A-Z]+)[1-9]\d*$/i)?.[1] || "";
  let column = 0;
  for (const char of letters.toUpperCase()) {
    column = column * 26 + char.charCodeAt(0) - 64;
    if (column > MAX_COLUMNS) return -1;
  }
  return column ? column - 1 : -1;
}
function spreadsheetCell(cell: Element, shared: string[]) {
  const kind = cell.getAttribute("t");
  const cached = first(cell, "v");
  const raw = cached?.textContent || "";
  if (kind === "inlineStr")
    return elements(cell, "t")
      .map((t) => t.textContent || "")
      .join("");
  if (kind === "s") {
    const index = Number(raw);
    if (!raw || !Number.isInteger(index) || index < 0 || index >= shared.length)
      throw new Error("Invalid shared string in workbook.");
    return shared[index];
  }
  if (kind === "b") return raw === "1" ? "TRUE" : "FALSE";
  if (first(cell, "f") && !cached) return "[uncalculated formula]";
  return raw;
}
function repeat(element: Element, attribute: string, limit: number) {
  const raw =
    element.getAttributeNS(
      "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
      attribute,
    ) || "1";
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < 1)
    throw new Error("Invalid repeated spreadsheet cell.");
  return Math.min(number, limit);
}
function odsRows(sheet: Element) {
  const rows: string[][] = [];
  for (const row of elements(sheet, "table-row")) {
    const cells: string[] = [];
    for (const cell of Array.from(row.children).filter((e) =>
      ["table-cell", "covered-table-cell"].includes(e.localName),
    )) {
      const text =
        elements(cell, "p")
          .map((p) => p.textContent || "")
          .join("\n") ||
        cell.getAttributeNS(
          "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
          "string-value",
        ) ||
        cell.getAttributeNS(
          "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
          "value",
        ) ||
        "";
      const count = repeat(
        cell,
        "number-columns-repeated",
        MAX_COLUMNS - cells.length,
      );
      for (let i = 0; i < count; i++) cells.push(text);
      if (cells.length >= MAX_COLUMNS) break;
    }
    const count = repeat(row, "number-rows-repeated", MAX_ROWS - rows.length);
    for (let i = 0; i < count; i++) rows.push([...cells]);
    if (rows.length >= MAX_ROWS) break;
  }
  return rows;
}
function bounded(sections: OfficeSection[]) {
  let remaining = MAX_TEXT;
  return sections.slice(0, MAX_SECTIONS).map((section) => {
    const trim = (text: string) => {
      const output = text.slice(0, remaining);
      remaining -= output.length;
      return output;
    };
    return {
      title: section.title,
      paragraphs: section.paragraphs.slice(0, MAX_ROWS).map(trim),
      ...(section.rows
        ? {
            rows: section.rows
              .slice(0, MAX_ROWS)
              .map((row) => row.slice(0, MAX_COLUMNS).map(trim)),
          }
        : {}),
    };
  });
}

/** Local content projection only: never evaluates formulas or renders XML as HTML. */
export async function readOfficePreview(
  blob: Blob,
  filename: string,
  signal: AbortSignal = new AbortController().signal,
  assetsBase?: string,
): Promise<OfficeSection[]> {
  const extension = filename.toLowerCase().split(".").pop();
  if (extension === "rtf") return readRtfPreview(blob);
  if (["doc", "xls", "ppt"].includes(extension || ""))
    return readLegacyOfficeContent(blob, filename, signal, assetsBase);
  const archive = await openBoundedXmlArchive(blob);
  let sections: OfficeSection[] = [];
  if (extension === "docx") {
    const doc = await archive.readXml("word/document.xml");
    const body = first(doc, "body");
    if (!body) throw new Error("Word document body is missing.");
    sections = [{ title: "Document", paragraphs: plainParagraphs(body, "t") }];
  } else if (extension === "pptx") {
    const doc = await archive.readXml("ppt/presentation.xml");
    const items = elements(doc, "sldId").slice(0, MAX_SECTIONS);
    const paths = await relatedParts(
      archive,
      "ppt/_rels/presentation.xml.rels",
      "ppt",
      "slide",
      items,
    );
    for (const path of paths) {
      sections.push({
        title: "Slide " + (sections.length + 1),
        paragraphs: plainParagraphs(await archive.readXml(path), "t"),
      });
    }
  } else if (extension === "xlsx") {
    const doc = await archive.readXml("xl/workbook.xml");
    const items = elements(doc, "sheet").slice(0, MAX_SECTIONS);
    const paths = await relatedParts(
      archive,
      "xl/_rels/workbook.xml.rels",
      "xl",
      "worksheet",
      items,
    );
    const shared = archive.names.includes("xl/sharedStrings.xml")
      ? elements(await archive.readXml("xl/sharedStrings.xml"), "si").map((s) =>
          elements(s, "t")
            .map((t) => t.textContent || "")
            .join(""),
        )
      : [];
    for (let i = 0; i < paths.length; i++) {
      const sheet = await archive.readXml(paths[i]);
      const rows = elements(sheet, "row")
        .slice(0, MAX_ROWS)
        .map((row) => {
          const cells: string[] = [];
          for (const cell of elements(row, "c")) {
            const col = columnNumber(cell.getAttribute("r") || "");
            if (col >= 0) cells[col] = spreadsheetCell(cell, shared);
          }
          return Array.from(
            { length: cells.length },
            (_, col) => cells[col] || "",
          );
        });
      sections.push({
        title: items[i].getAttribute("name") || "Sheet " + (i + 1),
        paragraphs: [],
        rows,
      });
    }
  } else if (
    extension === "odt" ||
    extension === "ods" ||
    extension === "odp"
  ) {
    const expected = { odt: "text", ods: "spreadsheet", odp: "presentation" }[
      extension
    ];
    if (
      (await archive.readText("mimetype")).trim() !==
      "application/vnd.oasis.opendocument." + expected
    )
      throw new Error("OpenDocument type does not match the attachment.");
    const doc = await archive.readXml("content.xml");
    const body = first(doc, "body");
    if (!body) throw new Error("OpenDocument content body is missing.");
    if (extension === "odt") {
      const text = first(body, "text");
      if (!text) throw new Error("Document content is missing.");
      const paragraphs = Array.from(text.querySelectorAll("*"))
        .filter((e) => ["p", "h"].includes(e.localName))
        .slice(0, MAX_ROWS)
        .map((e) => e.textContent || "");
      sections = [{ title: "Document", paragraphs }];
    } else if (extension === "ods") {
      sections = elements(body, "table")
        .slice(0, MAX_SECTIONS)
        .map((sheet, i) => ({
          title:
            sheet.getAttributeNS(
              "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
              "name",
            ) || "Sheet " + (i + 1),
          paragraphs: [],
          rows: odsRows(sheet),
        }));
    } else {
      sections = elements(body, "page")
        .slice(0, MAX_SECTIONS)
        .map((slide, i) => ({
          title: "Slide " + (i + 1),
          paragraphs: elements(slide, "p")
            .slice(0, MAX_ROWS)
            .map((p) => p.textContent || ""),
        }));
    }
  }
  if (!sections.length)
    throw new Error(
      "No readable document content. Download the original file.",
    );
  return bounded(sections);
}
