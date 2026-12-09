import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { zipSync, strToU8 } from "fflate";
import { createClientDocumentGateway, documentLimit } from "../../../services/project-leads-documents/gateway.mjs";
import { PhotoScanner } from "../../../services/project-leads-documents/scanner.mts";
import { SitePhotoStorage } from "../../../services/project-leads-documents/storage.mts";
import { extractDocumentText } from "../../../services/project-leads-documents/document-text.mts";
import { clientA, clientB, fixtureDatabase, literal, projectUser, sql } from "./document-db-fixture.mjs";

const pdfMime = "application/pdf";
const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const xlsxMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const pngMime = "image/png";
const jpegMime = "image/jpeg";
const scanner = new PhotoScanner();
const realStorage = new SitePhotoStorage();
const keys = [], removed = [], reconciliation = [];
const storage = {
  async put(key, bytes, mime) { keys.push(key); await realStorage.put(key, bytes, mime); },
  async remove(key) { await realStorage.remove(key); removed.push(key); },
  downloadUrl: (...args) => realStorage.downloadUrl(...args)
};
function gateway(database = fixtureDatabase()) {
  return createClientDocumentGateway({ database, scanner, storage, extractText: extractDocumentText,
    reconcile: async record => { reconciliation.push(record); } });
}
function file(originalname, mimetype, buffer) {
  return { originalname, mimetype, buffer, size: buffer.length };
}
function pdf(text) {
  const stream = "BT /F1 12 Tf 20 100 Td (" + text + ") Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "endstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let output = "%PDF-1.4\n";
  const offsets = [];
  for (const [index, value] of objects.entries()) {
    offsets.push(Buffer.byteLength(output));
    output += (index + 1) + " 0 obj\n" + value + "\nendobj\n";
  }
  const start = Buffer.byteLength(output);
  output += "xref\n0 6\n0000000000 65535 f \n" +
    offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n";
  return Buffer.from(output);
}
const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const officeDocument = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const contentTypes = "http://schemas.openxmlformats.org/package/2006/content-types";
function office(parts) {
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(parts).map(([key, value]) => [key, strToU8(value)]))));
}
function docx(text) {
  return office({
    "[Content_Types].xml": '<Types xmlns="' + contentTypes + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="' + relationships + '"><Relationship Id="rId1" Type="' + officeDocument + '/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' + text + '</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'
  });
}
function xlsx(text) {
  return office({
    "[Content_Types].xml": '<Types xmlns="' + contentTypes + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="' + relationships + '"><Relationship Id="rId1" Type="' + officeDocument + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + officeDocument + '"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships xmlns="' + relationships + '"><Relationship Id="rId1" Type="' + officeDocument + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>' + text + '</t></is></c></row></sheetData></worksheet>'
  });
}
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPgT9kCAAGtASh9jUs/AAAAAElFTkSuQmCC", "base64");
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDk6KKK+wPkz//Z", "base64");
const files = [
  file("design.pdf", pdfMime, pdf("hydraulic scope")),
  file("proposal.docx", docxMime, docx("engineering proposal")),
  file("schedule.xlsx", xlsxMime, xlsx("delivery schedule")),
  file("photo.png", pngMime, png),
  file("photo.jpg", jpegMime, jpeg)
];
const checksum = bytes => createHash("sha256").update(bytes).digest("hex");
async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200);
  return { bytes: Buffer.from(await response.arrayBuffer()), disposition: response.headers.get("content-disposition") };
}
async function count(table) {
  // Fixed table names only, never request input.
  assert.ok(["stored_files", "attachments", "audit_logs"].includes(table));
  return Number(await sql("SELECT count(*) FROM project_leads." + table + ";"));
}

test("real signed-context document lifecycle on disposable PostgreSQL, RustFS and ClamAV", async t => {
  const service = gateway();
  const documents = [];

  await t.test("upload all five actual formats, preserve SHA-256 and exact download bytes", async () => {
    for (const [index, original] of files.entries()) {
      const result = await gateway(fixtureDatabase(index % 3 + 1)).upload(clientA, index === 0 ? "DRAWING" : "OTHER", 0, original);
      const doc = result.document;
      assert.equal(doc.checksum, checksum(original.buffer));
      assert.equal(doc.sizeBytes, original.size);
      assert.equal(doc.filename, original.originalname);
      assert.equal(doc.fileVersion, 1);
      assert.equal(doc.contentIndexed, index < 3);
      assert.ok(doc.scannedAt);
      assert.equal(result.actor.id, projectUser(index % 3 + 1));
      assert.equal(Object.hasOwn(doc, "storageKey"), false);
      documents.push(doc);
      const link = await service.download(clientA, doc.id);
      assert.equal(link.expiresInSeconds, 300);
      assert.equal(new URL(link.url).searchParams.get("X-Amz-Expires"), "300");
      const fetched = await read(link.url);
      assert.deepEqual(fetched.bytes, original.buffer);
      assert.match(fetched.disposition, /^attachment/);
      // Removing the signature must not give anonymous access.
      const unsigned = new URL(link.url); unsigned.search = "";
      const denied = await fetch(unsigned, { signal: AbortSignal.timeout(15000) });
      assert.equal(denied.ok, false);
      await denied.body?.cancel();
      const actor = await sql('SELECT "uploadedById" FROM project_leads.stored_files WHERE id=' + literal(doc.fileId) + ';');
      assert.equal(actor, projectUser(index % 3 + 1));
    }
    assert.equal(await count("stored_files"), 5);
    assert.equal(await count("attachments"), 5);
    assert.equal(await count("audit_logs"), 5);
  });

  await t.test("owner-scoped search by filename, category and extracted content, with keyset paging", async () => {
    for (const query of ["design.pdf", "DRAWING", "hydraulic scope", "engineering proposal", "delivery schedule"]) {
      const result = await service.search(clientA, query);
      assert.equal(result.items.length, 1, query);
      assert.equal(Object.hasOwn(result.items[0], "storageKey"), false);
      assert.equal(Object.hasOwn(result.items[0], "extractedText"), false);
    }
    const all = [];
    let cursor = null;
    do {
      const page = await service.search(clientA, "", 2, cursor);
      all.push(...page.items.map(item => item.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    assert.equal(new Set(all).size, 5);
    assert.equal(all.length, 5);
    assert.equal((await service.search(clientB, "")).items.length, 0);
    assert.equal((await service.search(clientA, "no match")).items.length, 0);
  });

  await t.test("all four existing roles read; viewer write, revoked sessions and wrong workspace denied", async () => {
    for (let index = 1; index <= 4; index++) {
      const response = await gateway(fixtureDatabase(index)).search(clientA);
      assert.equal(response.actor.id, projectUser(index));
      assert.equal(response.items.length, 5);
    }
    const before = keys.length;
    await assert.rejects(gateway(fixtureDatabase(4)).upload(clientA, "OTHER", 0, files[0]), { sqlstate: "42501" });
    await assert.rejects(gateway(fixtureDatabase(1, "revoked")).search(clientA), { sqlstate: "28000" });
    await assert.rejects(gateway(fixtureDatabase(1, "active", "00000000-0000-4000-8000-000000000002")).search(clientA), { sqlstate: "42501" });
    await assert.rejects(service.download(clientB, documents[0].id), { sqlstate: "PT404" });
    assert.equal(keys.length, before);
    for (const role of ["anon", "authenticated", "service_role"]) {
      const access = await sql("SELECT has_function_privilege(" + literal(role) + "," + literal("project_leads.commit_client_document(uuid,uuid,text,integer,text,text,bigint,text,text,text)") + ",'EXECUTE');");
      assert.equal(access, "f");
    }
  });

  await t.test("PDF and image previews preserve bytes; Office preview is rejected", async () => {
    for (const index of [0, 3, 4]) {
      const preview = await service.download(clientA, documents[index].id, true);
      const result = await read(preview.url);
      assert.deepEqual(result.bytes, files[index].buffer);
      assert.match(result.disposition, /^inline/);
    }
    for (const index of [1, 2]) await assert.rejects(service.download(clientA, documents[index].id, true), { sqlstate: "22023" });
  });

  await t.test("two concurrent replacements: one version 2, one conflict, no orphan and version 1 intact", async () => {
    const replacement = file("design.pdf", pdfMime, pdf("revised hydraulic scope"));
    const before = keys.length;
    const results = await Promise.allSettled([
      service.upload(clientA, "DRAWING", 1, replacement),
      service.upload(clientA, "DRAWING", 1, replacement)
    ]);
    const success = results.filter(result => result.status === "fulfilled");
    const failures = results.filter(result => result.status === "rejected");
    assert.equal(success.length, 1, JSON.stringify(results));
    assert.equal(failures.length, 1);
    assert.equal(failures[0].reason.sqlstate, "PT409");
    assert.equal(success[0].value.document.fileVersion, 2);
    assert.equal(keys.length, before + 2);
    assert.equal(removed.length, 1);
    assert.ok(keys.slice(before).includes(removed[0]));
    const missing = await fetch(realStorage.downloadUrl(removed[0], "design.pdf"), { signal: AbortSignal.timeout(15000) });
    assert.equal(missing.status, 404);
    await missing.body?.cancel();
    const history = (await service.search(clientA, "design.pdf")).items;
    assert.deepEqual(history.map(item => item.fileVersion), [2, 1]);
    const original = await read((await service.download(clientA, documents[0].id)).url);
    assert.deepEqual(original.bytes, files[0].buffer);
    const updated = await read((await service.download(clientA, history[0].id)).url);
    assert.deepEqual(updated.bytes, replacement.buffer);
    assert.equal(await count("stored_files"), 6);
    assert.equal(await count("attachments"), 6);
    assert.equal(await count("audit_logs"), 6);
    assert.deepEqual(reconciliation, []);
  });

  await t.test("real rejected scan and unavailable scanner create no object, attachment or audit", async () => {
    const before = keys.length;
    const rejected = file("rejected.pdf", pdfMime, Buffer.concat([pdf("clean"), Buffer.from("PLPDE_CI_SCAN_MARKER")]));
    await assert.rejects(service.upload(clientA, "OTHER", 0, rejected), { status: 400 });
    const prior = process.env.CLAMD_PORT;
    try {
      process.env.CLAMD_PORT = "1";
      await assert.rejects(service.upload(clientA, "OTHER", 0, file("unavailable.pdf", pdfMime, pdf("unavailable"))), { status: 503 });
    } finally { if (prior === undefined) delete process.env.CLAMD_PORT; else process.env.CLAMD_PORT = prior; }
    await assert.rejects(service.upload(clientA, "OTHER", 0, file("bad.pdf", pdfMime, Buffer.from("not a PDF"))), { status: 400 });
    await assert.rejects(service.upload(clientA, "OTHER", 0, file("large.pdf", pdfMime, Buffer.alloc(documentLimit + 1))), { status: 400 });
    assert.equal(keys.length, before);
    assert.equal(await count("stored_files"), 6);
    assert.equal(await count("audit_logs"), 6);
  });

  await t.test("bounded text extraction retains the original limits", async () => {
    assert.equal((await extractDocumentText(docx("a".repeat(210000)), docxMime)).length, 200000);
    assert.equal(await extractDocumentText(docx("a".repeat(2 * 1024 * 1024 + 1)), docxMime), null);
    assert.equal(await extractDocumentText(Buffer.from("invalid office"), docxMime), null);
    assert.equal(await extractDocumentText(png, pngMime), null);
    const previous = process.env.PDFTOTEXT_PATH;
    try {
      process.env.PDFTOTEXT_PATH = "/nonexistent-disposable-pdftotext";
      assert.equal(await extractDocumentText(files[0].buffer, pdfMime), null);
    } finally { if (previous === undefined) delete process.env.PDFTOTEXT_PATH; else process.env.PDFTOTEXT_PATH = previous; }
  });
});
