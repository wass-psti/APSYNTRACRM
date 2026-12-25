import Papa from "papaparse";
import { secure, key, normalize, type Round, type Entry } from "./selection.ts";
export function parse(text: string) {
  const result = Papa.parse<string[]>(text, {
    delimiter: ",",
    skipEmptyLines: false,
  });
  if (result.errors.length)
    throw Error("Invalid CSV. Check quotes and columns.");
  const rows = result.data;
  if (normalize(rows[0]?.[0] || "") === "name") rows.shift();
  if (rows.at(-1)?.length === 1 && rows.at(-1)?.[0] === "") rows.pop();
  return rows;
}
// Explicitly treating repeated names as separate tickets is opt-in.
export function pasteRows(text: string, separateTickets: boolean) {
  const counts = new Map<string, number>();
  return text.split(/\r?\n/).map((name) => {
    const normalized = normalize(name);
    if (!separateTickets || !normalized) return [name];
    const count = (counts.get(normalized) ?? 0) + 1;
    counts.set(normalized, count);
    return [name, count === 1 ? "" : "Entry " + count];
  });
}
export function addRows(rows: string[][]) {
  return (r: Round) => {
    const seen = new Set(r.people.map(key));
    let added = 0;
    for (const [name = "", ticket = "", flag = "", ...extra] of rows) {
      const fields = { name: name.trim(), ticket: ticket.trim() };
      const unique = key(fields);
      if (
        !normalize(name) ||
        seen.has(unique) ||
        extra.length ||
        !/^(true|false|yes|no|0|1)?$/i.test(flag.trim())
      )
        continue;
      const person: Entry = {
        ...fields,
        id: secure().randomUUID(),
        excluded: /^(true|yes|1)$/i.test(flag.trim()),
      };
      r.people.push(person);
      seen.add(unique);
      added++;
    }
    return added + " added · " + (rows.length - added) + " skipped";
  };
}
export function csv(rows: string[][]) {
  return (
    "\ufeff" +
    Papa.unparse(
      rows.map((row) =>
        row.map((s) =>
          /^[\s\u200b-\u200f]*[=+@\-]/.test(s.normalize("NFKC")) ? "'" + s : s,
        ),
      ),
      { quotes: true, escapeFormulae: true },
    )
  );
}
export function download(file: string, rows: string[][]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  a.download = file + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
