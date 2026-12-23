import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { chromium } from "playwright";
import { build } from "vite";

assert.ok(process.argv[2] && process.argv[3], "Supply isolated npm directory and evidence directory");
const deps = resolve(process.argv[2]);
const evidence = resolve(process.argv[3]);
const output = join(evidence, "bundle");
await mkdir(evidence, { recursive: true });
const pkg = join(deps, "node_modules/reamkit");
assert.equal(JSON.parse(await readFile(join(pkg, "package.json"), "utf8")).version, "1.36.1");
await build({
  configFile: false, root: process.cwd(), logLevel: "warn",
  resolve: { alias: { reamkit: join(pkg, "dist/esm/index.js") } },
  build: {
    lib: { entry: resolve("scripts/chatroom-legacy-review/worker.mjs"), formats: ["es"], fileName: () => "legacy-review.js" },
    outDir: output, emptyOutDir: true, target: "es2022", minify: "oxc",
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const policy = (await readFile("index.html", "utf8"))
  .match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/?\s*>/i)?.[1];
assert.ok(policy);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const bundle = await readFile(join(output, "legacy-review.js"));
assert.ok(bundle.length <= 25 * 1024 * 1024);
const paths = [];
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  paths.push(path);
  if (path === "/") {
    response.writeHead(200, {"Content-Type":"text/html"});
    response.end('<!doctype html><meta http-equiv="Content-Security-Policy" content="' + policy + '"><title>Legacy review</title>');
  } else if (path === "/legacy-review.js") {
    response.writeHead(200, {"Content-Type":"text/javascript","Cache-Control":"no-store"});
    response.end(bundle);
  } else { response.writeHead(404); response.end(); }
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
const rows = [];
const outside = [];
try {
  browser = await chromium.launch();
  const context = await browser.newContext({serviceWorkers:"block"});
  context.on("request", request => {
    if (new URL(request.url()).origin !== origin) outside.push(new URL(request.url()).origin);
  });
  await context.route("**/*", route => {
    if (new URL(route.request().url()).origin !== origin) return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  await page.goto(origin);
  assert.ok(!paths.includes("/legacy-review.js"), "Parser must not load at ordinary startup");
  async function run(format, bytes) {
    return page.evaluate(async ({format, input}) => {
      const bytes = Uint8Array.from(atob(input), c => c.charCodeAt(0));
      const worker = new Worker("/legacy-review.js", { type: "module" });
      const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,"0")).join("");
      const digest = async () => hex(await crypto.subtle.digest("SHA-256", bytes));
      const before = await digest();
      try {
        const result = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("Extraction timeout")), 15000);
          worker.onmessage = event => {clearTimeout(timer); resolve(event.data);};
          worker.onerror = event => {clearTimeout(timer); reject(new Error(event.message));};
          worker.postMessage({format,bytes});
        });
        return {...result, mainBefore: before, mainAfter: await digest()};
      } finally { worker.terminate(); }
    }, {format,input:bytes.toString("base64")});
  }
  const fixtures = [
    ["word.doc", [["CP-OFFICE-WORD","CP-WORD-PAGE-TWO"]]],
    ["sheet.xls", [["CP-OFFICE-XLS","12345"],["CP-XLS-SHEET-TWO","67890"]]],
    ["slides.ppt", [["CP-OFFICE-PPT"],["CP-PPT-SLIDE-TWO"]]],
  ];
  for (const [name, markers] of fixtures) {
    const file = resolve("scripts/fixtures/chatroom-office", name);
    const bytes = await readFile(file);
    const format = name.split(".").pop();
    const result = await run(format, bytes);
    assert.equal(result.ok,true,name+" extraction");
    assert.equal(result.format,format);
    assert.equal(result.sections.length,markers.length,name+" section count");
    for(let i=0;i<markers.length;i++) {
      const section = JSON.stringify(result.sections[i]);
      for(const marker of markers[i]) assert.ok(section.includes(marker),name+" missing "+marker);
    }
    for(const digest of [result.before,result.after,result.mainBefore,result.mainAfter,sha(await readFile(file))])
      assert.equal(digest,sha(bytes),name+" original integrity");
    const row = {name,sections:result.sections.length,markers:markers.flat().length,sha256:sha(bytes),elapsedMs:result.elapsedMs};
    rows.push(row);
    console.log("LOCAL_LEGACY_PASS",JSON.stringify(row));
  }
  assert.equal((await run("doc",Buffer.from("not a document"))).ok,false);
  const word = await readFile(resolve("scripts/fixtures/chatroom-office/word.doc"));
  assert.equal((await run("xls",word)).ok,false);
  assert.deepEqual(outside,[]);
  const lock = JSON.parse(await readFile(join(deps,"package-lock.json"),"utf8"));
  console.log("LEGACY_REVIEW_LOCK",JSON.stringify(lock.packages));
  console.log("LOCAL_LEGACY_EVIDENCE",JSON.stringify({bundleBytes:bundle.length,bundleSha256:sha(bundle),files:await readdir(output),policySha256:sha(policy),rows,outside}));
} finally {
  await writeFile(join(evidence,"results.json"),JSON.stringify({rows,outside,bundleBytes:bundle.length,policySha256:sha(policy)},null,2));
  await browser?.close();
  await new Promise(done=>server.close(done));
}
