import type { OfficeSection } from "./office-preview.ts";

const MAX_INPUT = 20 * 1024 * 1024;
const MAX_SECTIONS = 40;
const MAX_ROWS = 1000;
const MAX_COLUMNS = 100;
const MAX_TEXT = 1024 * 1024;
const unavailable =
  "This document cannot be reviewed locally. Download the original file.";

type WorkerResult = {
  ok: boolean;
  format?: string;
  before?: string;
  after?: string;
  sections?: OfficeSection[];
};

function validSections(sections: unknown): sections is OfficeSection[] {
  if (!Array.isArray(sections) || !sections.length || sections.length > MAX_SECTIONS)
    return false;
  let length = 0;
  const validText = (text: unknown) => {
    if (typeof text !== "string") return false;
    length += text.length;
    return length <= MAX_TEXT + 4096;
  };
  return sections.every((section) =>
    section && validText(section.title) &&
    Array.isArray(section.paragraphs) && section.paragraphs.length <= MAX_ROWS &&
    section.paragraphs.every(validText) &&
    (section.rows === undefined ||
      (Array.isArray(section.rows) && section.rows.length <= MAX_ROWS &&
        section.rows.every((row: unknown) =>
          Array.isArray(row) && row.length <= MAX_COLUMNS && row.every(validText)))),
  );
}

// The parser is a separate, same-origin worker loaded only on legacy preview.
export async function readLegacyOfficeContent(
  blob: Blob,
  filename: string,
  signal: AbortSignal,
  assetsBase: string = new URL(".", import.meta.url).href,
): Promise<OfficeSection[]> {
  const format = filename.toLowerCase().split(".").pop() || "";
  if (!["doc", "xls", "ppt"].includes(format) || !blob.size || blob.size > MAX_INPUT)
    throw new Error(unavailable);
  if (signal.aborted) throw new Error("Preview closed.");
  // Transfer only a fresh copy. The original Blob and its download URL survive.
  const buffer = await blob.arrayBuffer();
  if (signal.aborted) throw new Error("Preview closed.");
  const url = new URL("chatroom-legacy-office-content.js", assetsBase);
  return new Promise<OfficeSection[]>((resolve, reject) => {
    let worker: Worker;
    try { worker = new Worker(url, { type: "module" }); }
    catch { reject(new Error(unavailable)); return; }
    let finished = false;
    const finish = (error?: Error, sections?: OfficeSection[]) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      worker.terminate();
      if (error || !sections) reject(error || new Error(unavailable));
      else resolve(sections);
    };
    const abort = () => finish(new Error("Preview closed."));
    const timer = setTimeout(() => finish(new Error("Document review timed out. Download the original file.")), 15_000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
      if (!data?.ok || data.format !== format ||
          typeof data.before !== "string" || data.before !== data.after ||
          !validSections(data.sections)) {
        finish(new Error(unavailable));
      } else finish(undefined, data.sections);
    };
    worker.onerror = () => finish(new Error(unavailable));
    worker.onmessageerror = () => finish(new Error(unavailable));
    try {
      if (signal.aborted) abort();
      else worker.postMessage({ format, bytes: new Uint8Array(buffer) }, [buffer]);
    } catch { finish(new Error(unavailable)); }
  });
}
