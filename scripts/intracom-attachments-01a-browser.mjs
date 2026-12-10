import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createServer as createViteServer } from "vite";
import { chromium } from "playwright";
import { createIntracomRepository } from "../frontend/apps/Intracom/native-repository.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from "../frontend/workspace-identity.js";

const apiUrl = (process.env.API_URL || "").replace(/\/$/, "");
const apiKey = process.env.PUBLISHABLE_KEY || process.env.ANON_KEY || "";
const dbContainer = process.env.CP_INTRACOM_DB_CONTAINER || "";
assert.ok(apiUrl, "API_URL is required");
assert.ok(apiKey, "PUBLISHABLE_KEY is required");
assert.ok(dbContainer, "CP_INTRACOM_DB_CONTAINER is required");

const quote = (value) => "'" + String(value).replace(/'/g, "''") + "'";

function sql(query) {
  return execFileSync(
    "docker",
    [
      "exec", dbContainer, "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1",
      "-U", "supabase_admin", "-d", "postgres", "-c", query,
    ],
    { encoding: "utf8", timeout: 15000 },
  ).trim();
}

async function apiRequest(path, { method = "GET", body, token } = {}) {
  const response = await fetch(apiUrl + path, {
    method,
    headers: {
      apikey: apiKey,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = raw;
  }
  return { status: response.status, data };
}

async function createSignedUser() {
  const email = "intracom-attachments-" + randomUUID() + "@example.test";
  const password = "Attachment-" + randomBytes(24).toString("base64url") + "Aa1!";
  const signup = await apiRequest("/auth/v1/signup", {
    method: "POST",
    body: { email, password },
  });
  assert.ok(signup.status === 200 || signup.status === 201, "Disposable signup failed");
  let session = signup.data;
  if (!session.access_token) {
    const login = await apiRequest("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email, password },
    });
    assert.equal(login.status, 200, "Disposable password sign-in failed");
    session = login.data;
  }
  const id = session.user?.id;
  assert.match(id || "", /^[a-f0-9-]{36}$/i);
  assert.ok(session.access_token);
  const verified = await apiRequest("/auth/v1/user", { token: session.access_token });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.id, id);
  return { id, token: session.access_token, label: "Attachment Browser", department: "SALES", company: "WASS" };
}

function seedDirectory(actor) {
  sql(
    "insert into public.workspaces(id) values (" + quote(workspaceId) + ") on conflict do nothing;" +
    "insert into dda.department(workspace_id,id,name) values (" +
    quote(workspaceId) + ",'SALES','Sales and Marketing') on conflict (workspace_id,id) do nothing;",
  );
  sql(
    "insert into public.profiles(id,display_name,status) values (" +
    quote(actor.id) + ",'Fixture Attachment Browser','active') on conflict (id) do update set display_name=excluded.display_name,status='active';" +
    "insert into public.workspace_members(workspace_id,user_id,active) values (" +
    quote(workspaceId) + "," + quote(actor.id) + ",true) on conflict (workspace_id,user_id) do update set active=true;" +
    "insert into dda.person(workspace_id,id,name,department_id,company) values (" +
    quote(workspaceId) + "," + quote(actor.id) + ",'Fixture Attachment Browser','SALES','WASS') " +
    "on conflict (workspace_id,id) do update set name=excluded.name,department_id=excluded.department_id,company=excluded.company;" +
    "insert into intracom.department_grant(workspace_id,user_id,department_id,can_post,can_moderate) values (" +
    quote(workspaceId) + "," + quote(actor.id) + ",'SALES',true,false) " +
    "on conflict (workspace_id,user_id,department_id) do update set can_post=true,can_moderate=false;",
  );
}

function repository(actor) {
  const auth = { isSignedIn: true, userId: actor.id };
  return createIntracomRepository({
    auth,
    workspaceId,
    api: {
      async rpc(name, args) {
        const result = await apiRequest("/rest/v1/rpc/" + name, {
          method: "POST",
          body: args,
          token: actor.token,
        });
        if (result.status !== 200) {
          const error = new Error(
            "INTRACOM RPC " + name + " failed with HTTP " + result.status,
          );
          error.code = result.data?.code;
          error.status = result.status;
          throw error;
        }
        return result.data;
      },
    },
  });
}

async function main() {
  const actor = await createSignedUser();
  seedDirectory(actor);
  const repo = repository(actor);
  const created = await repo.submit({
    requestId: randomUUID(),
    action: "create",
    record: {
      departmentId: "SALES",
      type: "Topic",
      title: "CP-INTRACOM-ATTACHMENTS-01A browser fixture",
      body: "Disposable real Storage and native attachment acceptance.",
    },
  });
  const threadId = created.threadId;
  const initial = await repo.loadThread(threadId);
  assert.ok(initial.actions.includes("attach"), "Native signed actions must include attachment posting");

  const config = {
    apiUrl,
    apiKey,
    workspaceId,
    threadId,
    actorId: actor.id,
    token: actor.token,
  };
  const apiOrigin = new URL(apiUrl).origin;
  const scriptNonce = randomBytes(18).toString("base64");
  const html = [
    "<!doctype html>",
    '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta http-equiv="Content-Security-Policy" content="default-src &#39;self&#39;; script-src &#39;self&#39; &#39;nonce-' + scriptNonce + '&#39;; style-src &#39;self&#39; &#39;unsafe-inline&#39;; img-src &#39;self&#39; data: blob:; frame-src &#39;self&#39; blob:; connect-src &#39;self&#39; ' + apiOrigin + '; object-src &#39;none&#39;">',
    '<link rel="stylesheet" href="/frontend/apps/Intracom/ui/portal.css">',
    "<title>INTRACOM Attachment Acceptance</title></head><body><main id=\"root\"></main>",
    '<script type="module" nonce="' + scriptNonce + '">',
    'import React from "react";',
    'import { createRoot } from "react-dom/client";',
    'import { AttachmentPanel } from "/frontend/apps/Intracom/ui/AttachmentPanel.js";',
    'import { createIntracomAttachmentClient } from "/frontend/apps/Intracom/attachments.js";',
    'import { createIntracomRepository } from "/frontend/apps/Intracom/native-repository.js";',
    "const config = " + JSON.stringify(config) + ";",
    'const auth = { isSignedIn: true, userId: config.actorId, async token() { return config.token; } };',
    'const api = { async rpc(name,args) { const response = await fetch(config.apiUrl + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: config.apiKey, Authorization: "Bearer " + config.token, "Content-Type": "application/json" }, body: JSON.stringify(args) }); const data = await response.json(); if (!response.ok) { const error = new Error(data.message || "RPC failed"); error.code = data.code; throw error; } return data; } };',
    'const repository = createIntracomRepository({ auth, api, workspaceId: config.workspaceId });',
    'const service = createIntracomAttachmentClient({ auth, workspaceId: config.workspaceId, baseUrl: config.apiUrl, apiKey: config.apiKey });',
    'const root = createRoot(document.getElementById("root"));',
    "let detail = null;",
    'function render() { if (!detail) { root.render(React.createElement("p", null, "Loading…")); return; } root.render(React.createElement("div", { className: "ic-react-root" }, React.createElement(AttachmentPanel, { threadId: config.threadId, attachments: detail.attachments, canUpload: detail.actions.includes("attach"), service, onUpload: async (file, attachmentId) => { const record = await service.upload(config.threadId, file, attachmentId); const command = { requestId: crypto.randomUUID(), threadId: config.threadId, expectedVersion: detail.thread.version, action: "attach", record }; window.__lastAttachmentCommand = command; window.__lastAttachmentAcknowledgement = await repository.submit(command); detail = await repository.loadThread(config.threadId); render(); } }))); }',
    'async function refresh() { detail = await repository.loadThread(config.threadId); render(); }',
    "window.__refreshAttachments = refresh;",
    "await refresh();",
    "</script></body></html>",
  ].join("\n");

  const vite = await createViteServer({
    configFile: false,
    root: process.cwd(),
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false },
  });
  const server = createServer((request, response) => {
    if (request.url === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }
    vite.middlewares(request, response, () => {
      response.writeHead(404);
      response.end("Not found");
    });
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  let browser;
  const pageErrors = [];
  try {
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.getByText("No attachments yet.").waitFor();

    const pdfBytes = Buffer.from(
      "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
      "utf8",
    );
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pXcAAAAASUVORK5CYII=",
      "base64",
    );

    await page.locator('input[aria-label="Choose attachment"]').setInputFiles({
      name: "proof.pdf",
      mimeType: "application/pdf",
      buffer: pdfBytes,
    });
    await page.getByRole("button", { name: "Upload attachment" }).click();
    await page.getByText("proof.pdf", { exact: true }).waitFor();
    assert.equal(await page.locator(".ic-attachment-row").count(), 1);

    const firstCommand = await page.evaluate(() => window.__lastAttachmentCommand);
    const replay = await repo.submit(firstCommand);
    assert.equal(replay.replayed, true, "Attachment command receipt must be idempotent");
    const firstStored = await repo.loadThread(threadId);
    assert.equal(firstStored.attachments.length, 1);
    assert.equal(firstStored.attachments[0].contentType, "application/pdf");
    assert.equal(firstStored.attachments[0].sizeBytes, pdfBytes.byteLength);
    assert.match(firstStored.attachments[0].sha256, /^[0-9a-f]{64}$/);

    await page.locator('input[aria-label="Choose attachment"]').setInputFiles({
      name: "diagram.png",
      mimeType: "image/png",
      buffer: pngBytes,
    });
    await page.getByRole("button", { name: "Upload attachment" }).click();
    await page.getByText("diagram.png", { exact: true }).waitFor();
    assert.equal(await page.locator(".ic-attachment-row").count(), 2);

    await page.getByRole("button", { name: "Quick view proof.pdf" }).click();
    await page.locator('iframe[title="Preview proof.pdf"]').waitFor();
    await page.getByRole("button", { name: "Close preview" }).click();
    await page.getByRole("button", { name: "Quick view diagram.png" }).click();
    await page.locator('img[alt="diagram.png"]').waitFor();
    const imageWidth = await page.locator('img[alt="diagram.png"]').evaluate((image) => image.naturalWidth);
    assert.equal(imageWidth, 1);
    await page.getByRole("button", { name: "Close preview" }).click();

    const [pdfDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download proof.pdf" }).click(),
    ]);
    assert.equal(pdfDownload.suggestedFilename(), "proof.pdf");
    assert.deepEqual(readFileSync(await pdfDownload.path()), pdfBytes);
    const [imageDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download diagram.png" }).click(),
    ]);
    assert.equal(imageDownload.suggestedFilename(), "diagram.png");
    assert.deepEqual(readFileSync(await imageDownload.path()), pngBytes);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText("proof.pdf", { exact: true }).waitFor();
    await page.getByText("diagram.png", { exact: true }).waitFor();
    assert.equal(await page.locator(".ic-attachment-row").count(), 2);

    const responsiveWidths = [];
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const overflows = await page.locator(".ic-attachment-panel").evaluate(
        (element) => element.scrollWidth > element.clientWidth + 1,
      );
      assert.equal(overflows, false, "Attachment panel must not overflow at " + width + "px");
      responsiveWidths.push(width);
    }
    assert.deepEqual(pageErrors, []);

    const result = {
      status: "passed",
      threadId,
      attachmentCount: 2,
      fileNames: ["proof.pdf", "diagram.png"],
      verifiedOriginalBytes: {
        pdf: pdfBytes.byteLength,
        png: pngBytes.byteLength,
      },
      idempotentReceiptReplay: replay.replayed,
      quickView: ["application/pdf", "image/png"],
      responsiveWidths,
      pageErrors,
    };
    mkdirSync("artifacts", { recursive: true });
    writeFileSync(
      resolve("artifacts/cp-intracom-attachments-01a-browser.json"),
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log("CP-INTRACOM-ATTACHMENTS-01A_BROWSER_ACCEPTANCE " + JSON.stringify(result));
  } finally {
    if (browser) await browser.close();
    await new Promise((resolveClose) => server.close(resolveClose));
    await vite.close();
  }
}

await main();
