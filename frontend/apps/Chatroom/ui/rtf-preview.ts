import type { OfficeSection } from "./office-preview.ts";

// A bounded text projection, not an RTF layout engine. Use the same content
// limits as the existing Office viewer; never interpret document instructions.
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_TEXT = 1024 * 1024;
const MAX_SECTIONS = 40;
const MAX_ROWS = 1000;
const MAX_DEPTH = 128;
const destinations = new Set([
  "fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "objdata",
  "header", "headerl", "headerr", "headerf", "footer", "footerl", "footerr",
  "footerf", "footnote", "annotation", "fldinst", "filetbl", "listtable",
  "listoverridetable", "themedata", "datastore", "generator", "xmlnstbl",
  "nonshppict", "shppict", "shp", "shpinst", "shprslt", "private", "pntext",
  "listtext", "latentstyles", "colorschememapping", "rsidtbl", "fontemb",
]);
const symbols: Record<string, string> = {
  "~": "\u00a0", "-": "\u00ad", "_": "\u2011", "\\": "\\", "{": "{", "}": "}",
};
const words: Record<string, string> = {
  par: "\n", line: "\n", tab: "\t", cell: "\t", row: "\n",
  emdash: "\u2014", endash: "\u2013", bullet: "\u2022",
  lquote: "\u2018", rquote: "\u2019", ldblquote: "\u201c", rdblquote: "\u201d",
};
type Group = { skip: boolean; hidden: boolean; unicodeFallback: number };

export async function readRtfPreview(blob: Blob): Promise<OfficeSection[]> {
  if (!blob.size || blob.size > MAX_BYTES)
    throw new Error("RTF exceeds the local preview file limit. Download the original file.");
  const decoder = new TextDecoder("windows-1252");
  // Single-byte decoding preserves byte offsets for \bin and hexadecimal escapes.
  const input = decoder.decode(await blob.arrayBuffer());
  if (!/^\{\\rtf1(?=[\\{}\s])/.test(input))
    throw new Error("This file does not contain a supported RTF document. Download the original file.");
  const invalid = () => new Error("Invalid RTF document. Download the original file.");
  const stack: Group[] = [];
  let state: Group = { skip: false, hidden: false, unicodeFallback: 1 };
  let fallback = 0, total = 0;
  const pages: string[] = [""];
  let page = 0;
  function append(text: string, unicode = false) {
    if (state.skip || state.hidden) return;
    if (!unicode && fallback > 0) { fallback--; return; }
    if (page >= MAX_SECTIONS || total >= MAX_TEXT) return;
    const part = text.slice(0, MAX_TEXT - total);
    pages[page] += part;
    total += part.length;
  }
  function newPage() {
    fallback = 0;
    if (state.skip || state.hidden) return;
    page++;
    if (page < MAX_SECTIONS) pages.push("");
  }

  for (let i = 0; i < input.length;) {
    const char = input[i++];
    if (char === "{") {
      if (stack.length >= MAX_DEPTH) throw invalid();
      stack.push(state);
      state = { ...state };
      fallback = 0;
    } else if (char === "}") {
      const previous = stack.pop();
      if (!previous) throw invalid();
      state = previous;
      fallback = 0;
      if (!stack.length) {
        if (input.slice(i).trim()) throw invalid();
        break;
      }
    } else if (!stack.length) {
      if (char.trim()) throw invalid();
    } else if (char === "\\") {
      if (i >= input.length) throw invalid();
      const symbol = input[i];
      if (symbol === "'") {
        const hex = input.slice(i + 1, i + 3);
        if (!/^[0-9a-f]{2}$/i.test(hex)) throw invalid();
        append(decoder.decode(Uint8Array.of(parseInt(hex, 16))));
        i += 3;
        continue;
      }
      if (!/[a-z]/i.test(symbol)) {
        i++;
        if (symbol === "*") state.skip = true;
        else if (Object.hasOwn(symbols, symbol)) append(symbols[symbol]);
        continue;
      }
      const start = i;
      while (i < input.length && /[a-z]/i.test(input[i])) i++;
      const word = input.slice(start, i);
      const numberStart = i;
      if (input[i] === "-" && /[0-9]/.test(input[i + 1] || "")) i++;
      while (i < input.length && /[0-9]/.test(input[i])) i++;
      const number = i > numberStart ? Number(input.slice(numberStart, i)) : undefined;
      if (number !== undefined && !Number.isSafeInteger(number)) throw invalid();
      if (input[i] === " ") i++;
      if (word === "bin") {
        if (number === undefined || number < 0 || number > input.length - i) throw invalid();
        i += number;
        continue;
      }
      if (destinations.has(word)) state.skip = true;
      if (state.skip) continue;
      if (word === "ansicpg" && number !== 1252)
        throw new Error("This RTF encoding is not supported by the content preview. Download the original file.");
      if (["mac", "pc", "pca"].includes(word))
        throw new Error("This RTF encoding is not supported by the content preview. Download the original file.");
      if (word === "uc") {
        if (number === undefined || number < 0 || number > 32) throw invalid();
        state.unicodeFallback = number;
      } else if (word === "u") {
        if (number === undefined || number < -32768 || number > 65535) throw invalid();
        fallback = 0;
        append(String.fromCharCode(number & 0xffff), true);
        fallback = state.unicodeFallback;
      } else if (word === "v") state.hidden = number !== 0;
      else if (word === "plain") state.hidden = false;
      else if (word === "page") newPage();
      else if (Object.hasOwn(words, word)) append(words[word]);
    } else if (char !== "\r" && char !== "\n") {
      append(char);
    }
  }
  if (stack.length) throw invalid();
  if (!pages.some((text) => text.trim()))
    throw new Error("No readable RTF content. Download the original file.");
  return pages.map((text, index) => ({
    title: pages.length === 1 ? "Document" : "Page " + (index + 1),
    paragraphs: text.split("\n").slice(0, MAX_ROWS),
  }));
}
