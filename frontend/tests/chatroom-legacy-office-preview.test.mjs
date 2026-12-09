import assert from "node:assert/strict";
import { test } from "node:test";
import { requestLegacyOfficePreview } from "../apps/Chatroom/ui/legacy-office-preview.ts";
import { attachmentPreviewFormat } from "../apps/Chatroom/ui/preview-contract.ts";

const path = [1, 2, 3, 4].map(n => "00000000-0000-0000-0000-00000000000" + n).join("/");
const media = { name: "sample.doc", kind: "file", contentType: "application/msword", sizeBytes: 4, objectPath: path };
const pdf = "%PDF-1.7\nsynthetic fixture";
const auth = () => ({ userId: "actor", isSignedIn: true, token: async () => "synthetic-token" });
const response = () => new Response(pdf, { headers: { "Content-Type": "application/pdf" } });
const signal = () => new AbortController().signal;

for (const format of ["doc", "xls", "ppt", "rtf"]) {
  test("request signed derived PDF for " + format, async () => {
    const file = { ...media, name: "sample." + format };
    const result = await requestLegacyOfficePreview(auth(), file, signal(), async (url, init) => {
      assert.equal(url, "/APSYNTRACRM/api/chatroom/office-preview");
      assert.equal(init.method, "POST");
      assert.equal(init.redirect, "error");
      assert.equal(init.credentials, "omit");
      assert.equal(init.headers.Authorization, "Bearer synthetic-token");
      assert.deepEqual(JSON.parse(init.body), { objectPath: path, format, sizeBytes: 4 });
      return response();
    });
    assert.equal(result.type, "application/pdf");
    assert.equal(await result.text(), pdf);
    assert.equal(file.name, "sample." + format);
  });
}
for (const [status, message] of [[401,/unavailable/],[403,/unavailable/],[404,/compatible local/],[405,/compatible local/],[422,/cannot be previewed/],[503,/compatible local/],[504,/timed out/]]) {
  test("safe original-download fallback " + status, async () => {
    await assert.rejects(requestLegacyOfficePreview(auth(), media, signal(), async () => new Response(null,{status})), message);
  });
}
for (const [body,mime] of [["bad","application/pdf"],[pdf,"text/html"],[null,"application/pdf"],[new Uint8Array(20*1024*1024+1),"application/pdf"]]) {
  test("reject invalid derived PDF " + String(body?.length) + " " + mime, async () => {
    await assert.rejects(requestLegacyOfficePreview(auth(),media,signal(),async()=>new Response(body,{headers:{"Content-Type":mime}})), /no usable PDF/);
  });
}
test("reject unsigned session before requesting conversion",async()=>{
  const a=auth();a.isSignedIn=false;
  await assert.rejects(requestLegacyOfficePreview(a,media,signal(),async()=>assert.fail("unexpected request")),/Sign in/);
});
test("reject changed session before requesting conversion",async()=>{
  const a=auth();a.token=async()=>{a.userId="other";return "synthetic";};
  await assert.rejects(requestLegacyOfficePreview(a,media,signal(),async()=>assert.fail("unexpected request")),/session changed/);
});
test("reject changed session after response",async()=>{
  const a=auth();
  await assert.rejects(requestLegacyOfficePreview(a,media,signal(),async()=>{a.userId="other";return response();}),/session changed/);
});
test("closed preview cancels conversion before request",async()=>{
  const c=new AbortController();c.abort();
  await assert.rejects(requestLegacyOfficePreview(auth(),media,c.signal,async()=>assert.fail("unexpected request")),/Preview closed/);
});
test("closed preview cancels incomplete response stream",async()=>{
  const c=new AbortController();let cancelled=false;
  const pending=requestLegacyOfficePreview(auth(),media,c.signal,async()=>new Response(new ReadableStream({
    start(controller){controller.enqueue(new TextEncoder().encode("%PDF-1.7\n"));},
    cancel(){cancelled=true;}
  }),{headers:{"Content-Type":"application/pdf"}}));
  setTimeout(()=>c.abort(),10);
  await assert.rejects(pending,/Preview closed/);
  assert.equal(cancelled,true);
});
test("network failure retains original-download fallback",async()=>{
  await assert.rejects(requestLegacyOfficePreview(auth(),media,signal(),async()=>{throw new TypeError("network");}),/compatible local/);
});
test("modern Office, PDF, text and image classification remains unchanged; generic RTF uses local content review",()=>{
  for (const [name,contentType,kind] of [["sample.docx","application/octet-stream","office"],["sample.pdf","application/pdf","pdf"],["sample.txt","text/plain","text"],["sample.png","image/png","image"],["sample.rtf","text/plain","office"],["sample.doc","application/octet-stream","office"],["sample.xls","application/octet-stream","office"],["sample.ppt","application/octet-stream","office"]]) {
    assert.equal(attachmentPreviewFormat({name,contentType,kind:"file"}).kind,kind);
  }
});
