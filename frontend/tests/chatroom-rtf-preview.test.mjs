import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { readRtfPreview } from "../apps/Chatroom/ui/rtf-preview.ts";

const read = (text) => readRtfPreview(new Blob([text]));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("actual legacy RTF fixture preserves two explicit pages and original bytes", async () => {
  const path = new URL("../../scripts/fixtures/chatroom-office/rich.rtf", import.meta.url);
  const bytes = readFileSync(path);
  const before = digest(bytes);
  const blob = new Blob([bytes]);
  const pages = await readRtfPreview(blob);
  assert.equal(pages.length, 2);
  assert.deepEqual(pages.map(p => p.title), ["Page 1", "Page 2"]);
  assert.ok(pages[0].paragraphs.includes("CP-OFFICE-RTF"));
  assert.ok(pages[0].paragraphs.includes("Rich document alpha"));
  assert.ok(pages[1].paragraphs.includes("CP-RTF-PAGE-TWO"));
  assert.equal(digest(Buffer.from(await blob.arrayBuffer())), before);
  assert.equal(digest(readFileSync(path)), before);
});

test("plain text, punctuation, Unicode, escaped braces, and paragraphs", async () => {
  const pages = await read(String.raw`{\rtf1\ansi\ansicpg1252\uc1 Hello \b world\b0\par caf\'e9 \u945? \{braces\} \\ \emdash\line next\tab cell}`);
  assert.deepEqual(pages[0].paragraphs, ["Hello world", "café α {braces} \\ —", "next\tcell"]);
});

test("non-content destinations, hidden text, binary and field instructions are omitted", async () => {
  const pages = await read(String.raw`{\rtf1\ansi{\fonttbl{\f0 Font;}}{\info{\author private}}{\*\unknown SECRET}{\pict\bin3 {}}}Public {\v hidden}text {\field{\*\fldinst HYPERLINK "https://invalid.example"}{\fldrslt visible}}}`);
  assert.deepEqual(pages[0].paragraphs, ["Public text visible"]);
});

test("unknown encoding, malformed groups, and misleading file type fail gracefully", async () => {
  await assert.rejects(read(String.raw`{\rtf1\ansi\ansicpg932 test}`), /encoding/);
  await assert.rejects(read(String.raw`{\rtf1\ansi broken`), /Invalid RTF/);
  await assert.rejects(read(String.raw`{\rtf1\ansi\bin100 abc}`), /Invalid RTF/);
  await assert.rejects(read("<html>not RTF</html>"), /supported RTF/);
  await assert.rejects(read(String.raw`{\rtf1\ansi{\fonttbl only metadata}}`), /No readable/);
});

test("existing preview limits bound RTF sections and input", async () => {
  const many = await read("{\\rtf1\\ansi " + "text\\page ".repeat(45) + "last}");
  assert.equal(many.length, 40);
  assert.ok(many.every(p => p.paragraphs.includes("text")));
  await assert.rejects(readRtfPreview(new Blob([new Uint8Array(20*1024*1024+1)])), /file limit/);
});
