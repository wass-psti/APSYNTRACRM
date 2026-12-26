/** Synthetic packaged/hosted media UI acceptance. No production storage or RPC writes. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const base = new URL(process.argv[2] || "http://127.0.0.1:8791").origin;
assert.ok(
  [
    "http://127.0.0.1:8791",
    "https://apsyntracrm.watchdog-521.workers.dev",
  ].includes(base),
);
const url = base + "/APSYNTRACRM/__cp_chatroom_media_fixture.html";
const fixtureHtml =
  '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/APSYNTRACRM/frontend/apsyntra-styles.bundle.css"><style>#fixture{width:calc(100% - 340px);margin:auto}@media(max-width:768px){#fixture{width:calc(100% - 24px)}}</style></head><body><main id="fixture"></main></body></html>';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
// Minimal valid stored ZIP fixtures exercise the existing bounded archive reader
// and local Office/OpenDocument projection without third-party services.
function storedZip(entries) {
  const local = [],
    central = [];
  let offset = 0;
  const crc32 = (bytes) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let n = 0; n < 8; n++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  for (const [path, content] of Object.entries(entries)) {
    const name = Buffer.from(path),
      bytes = Buffer.from(content),
      crc = crc32(bytes);
    const lh = Buffer.alloc(30),
      ch = Buffer.alloc(46);
    lh.writeUInt32LE(0x04034b50);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(bytes.length, 18);
    lh.writeUInt32LE(bytes.length, 22);
    lh.writeUInt16LE(name.length, 26);
    ch.writeUInt32LE(0x02014b50);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(bytes.length, 20);
    ch.writeUInt32LE(bytes.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    local.push(lh, name, bytes);
    central.push(ch, name);
    offset += lh.length + name.length + bytes.length;
  }
  const directory = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
const rel = (type, targets) =>
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  targets
    .map(
      (target, i) =>
        '<Relationship Id="rId' +
        (i + 1) +
        '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' +
        type +
        '" Target="' +
        target +
        '"/>',
    )
    .join("") +
  "</Relationships>";
const odf = (kind, body) =>
  storedZip({
    mimetype: "application/vnd.oasis.opendocument." + kind,
    "content.xml":
      '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"><office:body>' +
      body +
      "</office:body></office:document-content>",
  });
const officeFixtures = [
  {
    name: "fixture.docx",
    marker: "Word preview text",
    buffer: storedZip({
      "word/document.xml":
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Word preview text</w:t></w:r></w:p></w:body></w:document>',
    }),
  },
  {
    name: "fixture.xlsx",
    marker: "Workbook preview cell",
    next: "Second sheet cell",
    buffer: storedZip({
      "xl/workbook.xml":
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="First" r:id="rId1"/><sheet name="Second" r:id="rId2"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels": rel("worksheet", [
        "worksheets/sheet1.xml",
        "worksheets/sheet2.xml",
      ]),
      "xl/worksheets/sheet1.xml":
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row><c r="A1" t="inlineStr"><is><t>Workbook preview cell</t></is></c></row></sheetData></worksheet>',
      "xl/worksheets/sheet2.xml":
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row><c r="A1" t="inlineStr"><is><t>Second sheet cell</t></is></c></row></sheetData></worksheet>',
    }),
  },
  {
    name: "fixture.pptx",
    marker: "First slide text",
    next: "Second slide text",
    buffer: storedZip({
      "ppt/presentation.xml":
        '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId r:id="rId1"/><p:sldId r:id="rId2"/></p:sldIdLst></p:presentation>',
      "ppt/_rels/presentation.xml.rels": rel("slide", [
        "slides/slide2.xml",
        "slides/slide1.xml",
      ]),
      "ppt/slides/slide2.xml":
        '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>First slide text</a:t></a:r></a:p></p:sld>',
      "ppt/slides/slide1.xml":
        '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>Second slide text</a:t></a:r></a:p></p:sld>',
    }),
  },
  {
    name: "fixture.odt",
    marker: "OpenDocument text",
    buffer: odf(
      "text",
      "<office:text><text:p>OpenDocument text</text:p></office:text>",
    ),
  },
  {
    name: "fixture.ods",
    marker: "OpenDocument cell",
    buffer: odf(
      "spreadsheet",
      '<office:spreadsheet><table:table table:name="Sheet"><table:table-row><table:table-cell><text:p>OpenDocument cell</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet>',
    ),
  },
  {
    name: "fixture.odp",
    marker: "OpenDocument slide",
    buffer: odf(
      "presentation",
      "<office:presentation><draw:page><text:p>OpenDocument slide</text:p></draw:page></office:presentation>",
    ),
  },
];
let passed = 0;
try {
  for (const [width, theme] of [
    [1440, "light"],
    [390, "dark"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      permissions: ["microphone"],
    });
    // Apply the actual served application CSP to the media fixture. This catches
    // production-only restrictions that a permissive synthetic page misses.
    const entry = await page.request.get(base + "/APSYNTRACRM/");
    assert.ok(entry.ok(), "Application entry must be available");
    const csp = (await entry.text()).match(
      /<meta http-equiv="Content-Security-Policy" content="[^"]+"\s*\/?\s*>/i,
    );
    assert.ok(csp, "Served application CSP must be present");
    const html = fixtureHtml.replace("<head>", "<head>" + csp[0]);
    await page.addInitScript(() => {
      window.cpMediaCspViolations = [];
      document.addEventListener("securitypolicyviolation", (event) => {
        if (event.effectiveDirective === "media-src") {
          window.cpMediaCspViolations.push(event.blockedURI);
        }
      });
    });
    const errors = [],
      stored = new Map(),
      requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(url, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: html }),
    );
    await page.route("**/rest/v1/**", (route) => {
      errors.push("Unexpected live RPC");
      return route.abort();
    });
    await page.route("**/storage/v1/object/**", async (route) => {
      const request = route.request(),
        parsed = new URL(request.url());
      const prefix = "/chatroom-media/";
      const index = parsed.pathname.indexOf(prefix);
      if (index < 0) {
        errors.push("Unexpected live storage request");
        return route.abort();
      }
      const key = parsed.pathname.slice(index + prefix.length);
      const method = request.method();
      const headers = {
        "access-control-allow-origin": base,
        "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
        "access-control-allow-headers":
          "apikey,authorization,content-type,x-upsert",
      };
      if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
      assert.equal(
        request.headers().authorization,
        "Bearer synthetic-media-fixture",
      );
      requests.push({ key, method });
      if (method === "POST") {
        if (stored.has(key))
          return route.fulfill({ status: 409, headers, body: "Exists" });
        stored.set(key, {
          bytes: request.postDataBuffer(),
          type: request.headers()["content-type"],
        });
        return route.fulfill({ status: 200, headers, body: "{}" });
      }
      if (method === "GET" && stored.has(key)) {
        const object = stored.get(key);
        return route.fulfill({
          status: 200,
          headers,
          body: object.bytes,
          contentType: object.type,
        });
      }
      if (method === "DELETE") {
        stored.delete(key);
        return route.fulfill({ status: 200, headers, body: "{}" });
      }
      return route.fulfill({ status: 404, headers, body: "Missing fixture" });
    });

    // Actual binary legacy fixtures must be reviewed without a conversion service.
    const legacyFixtures = [
      ["doc", "word", "CP-OFFICE-WORD", null, "CP-WORD-PAGE-TWO"],
      ["xls", "sheet", "CP-OFFICE-XLS", "CP-XLS-SHEET-TWO", null],
      ["ppt", "slides", "CP-OFFICE-PPT", "CP-PPT-SLIDE-TWO", null],
    ].map(([format, name, marker, next, sameSection]) => ({
      format,
      name: name + "." + format,
      marker,
      next,
      sameSection,
      buffer: readFileSync(
        new URL(
          "./fixtures/chatroom-office/" + name + "." + format,
          import.meta.url,
        ),
      ),
      localLegacy: true,
    }));
    const conversionRequests = [];
    let legacyWorkerRequests = 0;
    page.on("request", (request) => {
      if (
        new URL(request.url()).pathname.endsWith(
          "/generated/chatroom-legacy-office-content.js",
        )
      )
        legacyWorkerRequests++;
    });
    await page.route(
      base + "/APSYNTRACRM/api/chatroom/office-preview",
      (route) => {
        conversionRequests.push(route.request().url());
        return route.fulfill({
          status: 503,
          body: "Unexpected native conversion",
        });
      },
    );

    async function mount(initial = null) {
      await page.goto(url);
      await page.evaluate(
        async ({ theme, initial }) => {
          document.documentElement.setAttribute("data-aps-monday-theme", theme);
          const { createChatroomHostSync } =
            await import("/APSYNTRACRM/frontend/chatroom-host.js");
          const workspaceId = "00000000-0000-4000-8000-000000000001";
          const userId = "20000000-0000-4000-8000-000000000001";
          const peerId = "20000000-0000-4000-8000-000000000002";
          const conversationId = "30000000-0000-4000-8000-000000000001";
          const timestamp = "2026-12-07T00:00:00Z";
          let callback,
            mediaSupported = !!initial,
            mediaCalls = 0,
            historyReads = 0;
          const messages = initial || [
            {
              id: "40000000-0000-4000-8000-000000000001",
              sequence: 1,
              senderId: peerId,
              senderName: "Fixture peer",
              body: "Existing text",
              createdAt: timestamp,
              recipientCount: 1,
              deliveredCount: 1,
              readCount: 1,
              revision: 0,
            },
          ];
          const participants = [
            { id: userId, name: "Fixture actor" },
            { id: peerId, name: "Fixture peer" },
          ].map((p) => ({
            ...p,
            lastReadSequence: messages.length,
            lastDeliveredSequence: messages.length,
          }));
          const streams = [];
          const getMedia = navigator.mediaDevices.getUserMedia.bind(
            navigator.mediaDevices,
          );
          navigator.mediaDevices.getUserMedia = async (constraints) => {
            const stream = await getMedia(constraints);
            streams.push(stream);
            return stream;
          };
          function assertFixtureScope(args) {
            if (
              args.p_workspace_id !== workspaceId ||
              args.p_conversation_id !== conversationId
            )
              throw Error("Unexpected history scope");
          }
          const api = {
            async rpc(name, args) {
              switch (name) {
                case "chatroom_directory_v1":
                  return {
                    workspaceId,
                    contacts: participants.map((p) => ({
                      id: p.id,
                      name: p.name,
                      hasPersonnel: false,
                    })),
                  };
                case "chatroom_list_conversations_v1":
                  return {
                    workspaceId,
                    conversations: [
                      {
                        id: conversationId,
                        kind: "direct",
                        title: null,
                        displayName: "Fixture peer",
                        createdAt: timestamp,
                        lastMessageAt: timestamp,
                        lastMessage: messages.at(-1),
                        unreadCount: 0,
                        managementVersion: 1,
                        mediaSupported,
                        canManageMembers: false,
                        lastSequence: messages.length,
                        participants,
                      },
                    ],
                  };
                case "chatroom_list_messages_v1": {
                  historyReads++;
                  assertFixtureScope(args);
                  const eligible = messages.filter(
                    (message) =>
                      args.p_before_sequence == null ||
                      message.sequence < args.p_before_sequence,
                  );
                  return {
                    workspaceId,
                    conversationId,
                    hasMore: eligible.length > args.p_limit,
                    messages: eligible
                      .slice(-args.p_limit)
                      .map((m) => ({ ...m })),
                  };
                }
                case "chatroom_mark_read_v1":
                case "chatroom_mark_delivered_v1":
                  return {
                    conversationId,
                    lastReadSequence: messages.length,
                    lastDeliveredSequence: messages.length,
                  };
                case "chatroom_send_media_v1": {
                  if (
                    !mediaSupported ||
                    args.p_workspace_id !== workspaceId ||
                    args.p_conversation_id !== conversationId
                  )
                    throw Error("Unexpected media scope");
                  mediaCalls++;
                  const media = {
                    kind: args.p_kind,
                    name: args.p_file_name,
                    contentType: args.p_content_type,
                    sizeBytes: args.p_size_bytes,
                    objectPath: [
                      workspaceId,
                      conversationId,
                      userId,
                      args.p_client_message_id,
                    ].join("/"),
                  };
                  const item = {
                    id: args.p_client_message_id,
                    sequence: messages.length + 1,
                    senderId: userId,
                    senderName: "Fixture actor",
                    body:
                      args.p_body ||
                      (media.kind === "voice"
                        ? "Voice message"
                        : "Attachment: " + media.name),
                    createdAt: timestamp,
                    recipientCount: 1,
                    deliveredCount: 0,
                    readCount: 0,
                    revision: 0,
                    media,
                  };
                  messages.push(item);
                  callback?.({
                    conversation_id: conversationId,
                    kind: "message",
                    sequence: item.sequence,
                  });
                  return { replayed: false, message: item };
                }
                default:
                  throw Error("Unexpected fixture RPC: " + name);
              }
            },
          };
          window.cpMediaFixture = {
            enable() {
              mediaSupported = true;
              callback?.({
                conversation_id: conversationId,
                kind: "receipt",
                sequence: messages.length,
              });
            },
            state() {
              return messages;
            },
            calls() {
              return mediaCalls;
            },
            historyReads() {
              return historyReads;
            },
            stopped() {
              return (
                streams.length > 0 &&
                streams.every((s) =>
                  s.getTracks().every((t) => t.readyState === "ended"),
                )
              );
            },
          };
          const auth = {
            isSignedIn: true,
            userId,
            async token() {
              return "synthetic-media-fixture";
            },
          };
          const realtime = {
            subscribePrivateTopic(_topic, handler) {
              callback = handler;
              return () => {
                callback = null;
              };
            },
          };
          const sync = createChatroomHostSync();
          if (
            !(await sync({
              container: document.querySelector("#fixture"),
              auth,
              api,
              userId,
              workspaceId,
              realtime,
            }))
          )
            throw Error("Mount failed");
        },
        { theme, initial },
      );
      const root = page.locator("[data-chatroom-root]");
      await root.locator(".chatroom-conversation-row").waitFor();
      await root.locator(".chatroom-conversation-row").click();
      await root.getByRole("textbox", { name: "Message text" }).waitFor();
      return root;
    }
    let root = await mount();
    assert.equal(
      await root
        .getByRole("button", { name: "Attach file", exact: true })
        .count(),
      0,
    );
    await page.evaluate(() => window.cpMediaFixture.enable());
    await root
      .getByRole("button", { name: "Attach file", exact: true })
      .waitFor();
    const filePicker = root.locator(
      'input[aria-label="Choose attachment file"]',
    );
    const imagePicker = root.locator('input[aria-label="Choose image file"]');
    const draft = root.locator(".chatroom-media-draft");
    const send = root.getByRole("button", {
      name: "Send message",
      exact: true,
    });
    const file = {
      name: "fixture.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("fixture bytes"),
    };
    await filePicker.setInputFiles(file);
    await draft.waitFor();
    assert.equal(stored.size, 0);
    await draft
      .getByRole("button", { name: "Remove attachment draft" })
      .click();
    await draft.waitFor({ state: "hidden" });
    assert.equal(requests.length, 0);
    await filePicker.setInputFiles(file);
    await root
      .getByRole("textbox", { name: "Message text" })
      .fill("File caption");
    await send.click();
    await root
      .locator(".chatroom-message-row")
      .filter({ hasText: "File caption" })
      .waitFor();
    await draft.waitFor({ state: "hidden" });
    const fileRow = root
      .locator(".chatroom-message-row")
      .filter({ hasText: "File caption" });
    await fileRow
      .getByRole("button", { name: "Load attachment", exact: true })
      .click();
    await fileRow
      .getByRole("link", { name: "Download", exact: true })
      .waitFor();
    const viewer = root.locator(".chatroom-preview-dialog");
    await fileRow
      .getByRole("button", { name: "Preview attachment", exact: true })
      .click();
    await viewer.getByText("fixture bytes", { exact: true }).waitFor();
    await viewer.getByRole("button", { name: "Zoom in", exact: true }).click();
    assert.equal(
      await viewer.locator(".chatroom-preview-body").getAttribute("data-zoom"),
      "125",
    );
    await viewer
      .getByRole("button", { name: "Full screen", exact: true })
      .click();
    assert.equal(await viewer.getAttribute("data-expanded"), "true");
    await page.keyboard.press("Escape");
    await viewer.waitFor({ state: "hidden" });
    assert.equal(stored.size, 1);
    await imagePicker.setInputFiles({
      name: "pixel.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV7sAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await draft.getByRole("img", { name: "Selected image preview" }).waitFor();
    await send.click();
    const imageRow = root
      .locator(".chatroom-message-row")
      .filter({ hasText: "pixel.png" });
    await imageRow.waitFor();
    await imageRow.scrollIntoViewIfNeeded();
    await imageRow
      .getByRole("img", { name: "pixel.png", exact: true })
      .waitFor();
    await imageRow
      .getByRole("button", { name: "Enlarge image", exact: true })
      .click();
    await viewer.getByRole("img", { name: "pixel.png", exact: true }).waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector(".chatroom-preview-dialog img")?.naturalWidth ===
        1,
    );
    await viewer.getByRole("button", { name: "Zoom in", exact: true }).click();
    assert.equal(
      await viewer.locator(".chatroom-preview-body").getAttribute("data-zoom"),
      "125",
    );
    await viewer
      .getByRole("button", { name: "Close preview", exact: true })
      .click();
    await viewer.waitFor({ state: "hidden" });
    assert.equal(stored.size, 2);
    const record = root.getByRole("button", {
      name: "Record voice message",
      exact: true,
    });
    await record.click();
    await root.getByRole("button", { name: "Stop", exact: true }).waitFor();
    await root
      .getByRole("button", { name: "Cancel recording", exact: true })
      .waitFor();
    await root
      .getByRole("button", { name: "Cancel recording", exact: true })
      .click();
    await record.waitFor();
    await page.waitForFunction(() => window.cpMediaFixture.stopped());
    assert.equal(await draft.count(), 0);
    await record.click();
    const stop = root.getByRole("button", { name: "Stop", exact: true });
    await stop.waitFor();
    await page.waitForTimeout(1250);
    await stop.click();
    const preview = draft.locator("audio");
    await preview.waitFor();
    await page.waitForFunction(() => window.cpMediaFixture.stopped());
    await preview.evaluate((audio) => audio.play());
    await page.waitForFunction(() => {
      const audio = document.querySelector(".chatroom-media-draft audio");
      return audio && audio.currentTime > 0 && !audio.error;
    });
    await preview.evaluate((audio) => audio.pause());
    assert.deepEqual(
      await page.evaluate(() => window.cpMediaCspViolations),
      [],
    );
    await send.click();
    const voice = root
      .locator(".chatroom-message-row")
      .filter({ hasText: "Voice message" });
    await voice
      .getByRole("button", { name: "Load voice message", exact: true })
      .click();
    const player = voice.locator("audio");
    await player.waitFor();
    await player.evaluate((audio) => audio.play());
    await page.waitForFunction(() =>
      Array.from(
        document.querySelectorAll(".chatroom-media-content audio"),
      ).some((a) => a.currentTime > 0),
    );
    assert.deepEqual(
      await page.evaluate(() => window.cpMediaCspViolations),
      [],
    );
    assert.equal(stored.size, 3);
    assert.equal(await page.evaluate(() => window.cpMediaFixture.calls()), 3);
    assert.equal(requests.filter((r) => r.method === "POST").length, 3);
    // Native PDF controls depend on browser support. Verify that only PDF
    // bytes get framed, with an explicit fallback when no viewer exists.
    function pdfFixture() {
      let text = "%PDF-1.4\n";
      const offsets = [0];
      const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>",
        "<< /Length 0 >>\nstream\nendstream",
      ];
      for (const [i, object] of objects.entries()) {
        offsets.push(Buffer.byteLength(text));
        text += i + 1 + " 0 obj\n" + object + "\nendobj\n";
      }
      const xref = Buffer.byteLength(text);
      text +=
        "xref\n0 5\n0000000000 65535 f \n" +
        offsets
          .slice(1)
          .map((n) => String(n).padStart(10, "0") + " 00000 n \n")
          .join("");
      text +=
        "trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
      return Buffer.from(text);
    }
    const readOfficePdf = (name) =>
      readFileSync(
        new URL("./fixtures/chatroom-office/" + name + ".pdf", import.meta.url),
      );
    const documents = [
      {
        name: "fixture.csv",
        mimeType: "text/csv",
        buffer: Buffer.from('A,B\n"hello, world",=2+2'),
        marker: "hello, world",
      },
      {
        name: "report.pdf",
        mimeType: "application/pdf",
        buffer: pdfFixture(),
        pdf: true,
      },
      ...["word", "sheet", "slides", "rich"].map((name) => ({
        name: "converted-" + name + ".pdf",
        mimeType: "application/pdf",
        buffer: readOfficePdf(name),
        pdf: true,
        pages: 2,
      })),
      {
        name: "encrypted.pdf",
        mimeType: "application/pdf",
        buffer: readOfficePdf("encrypted"),
        marker: "This PDF is password protected. Download the original file.",
      },
      {
        name: "malformed.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.7\ninvalid synthetic content\n"),
        marker: "Invalid PDF structure.",
      },
      ...officeFixtures.map((f) => ({
        ...f,
        mimeType: "application/octet-stream",
      })),
      {
        name: "rich.rtf",
        mimeType: "application/octet-stream",
        buffer: readFileSync(
          new URL("./fixtures/chatroom-office/rich.rtf", import.meta.url),
        ),
        marker: "CP-OFFICE-RTF",
        next: "CP-RTF-PAGE-TWO",
        localRtf: true,
      },
      ...legacyFixtures.map((f) => ({
        ...f,
        mimeType: "application/octet-stream",
      })),
      {
        name: "fixture.doc",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("legacy file"),
        marker:
          "This document cannot be reviewed locally. Download the original file.",
        localLegacy: true,
      },
      {
        name: "invalid.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("<html>invalid PDF</html>"),
        marker: "This file does not contain a valid PDF header.",
      },
    ];
    for (const item of documents) {
      if (item.name === "word.doc")
        assert.equal(
          legacyWorkerRequests,
          0,
          "Legacy parser must load only on demand",
        );
      await filePicker.setInputFiles({
        name: item.name,
        mimeType: item.mimeType,
        buffer: item.buffer,
      });
      await send.click();
      const row = root.locator(".chatroom-message-row").filter({
        has: page.getByText("Attachment: " + item.name, { exact: true }),
      });
      await row.waitFor();
      assert.equal(await row.count(), 1);
      const openAttachment = () =>
        row
          .getByRole("button", { name: "Preview attachment", exact: true })
          .click();
      if (item.name === "report.pdf") {
        // Deterministically exercise visibility transitions even in headless CI.
        // A separate real minimized Chromium window reproduced the original timeout.
        const hide = () =>
          page.evaluate(() => {
            Object.defineProperty(document, "visibilityState", {
              configurable: true,
              value: "hidden",
            });
            document.dispatchEvent(new Event("visibilitychange"));
          });
        const show = () =>
          page.evaluate(() => {
            Reflect.deleteProperty(document, "visibilityState");
            document.dispatchEvent(new Event("visibilitychange"));
          });
        const pending = async () => {
          await viewer
            .getByText("Rendering PDF page…", { exact: true })
            .waitFor();
          await page.waitForTimeout(250);
          assert.equal(
            await viewer.locator("canvas[data-rendered-page]").count(),
            0,
          );
          assert.equal(
            await viewer.locator("canvas").getAttribute("hidden"),
            "",
          );
        };
        try {
          await hide();
          await openAttachment();
          await pending();
          await viewer
            .getByRole("button", { name: "Close preview", exact: true })
            .click();
          await viewer.waitFor({ state: "hidden" });
          await show();
          console.log(
            "CP_CHATROOM_01F2_PDF_VISIBILITY_CANCEL_PASS",
            width,
            theme,
          );
          await hide();
          await openAttachment();
          await pending();
          await show();
          await viewer
            .locator("canvas[data-rendered-page='1']")
            .waitFor({ timeout: 35000 });
          console.log(
            "CP_CHATROOM_01F2_PDF_VISIBILITY_RESUME_PASS",
            width,
            theme,
          );
        } finally {
          await show();
        }
      } else await openAttachment();
      if (item.pdf) {
        const rendered = (pageNumber) =>
          viewer.locator("canvas[data-rendered-page='" + pageNumber + "']");
        await rendered(1).waitFor({ timeout: 35000 });
        const measure = async (pageNumber) =>
          rendered(pageNumber).evaluate((canvas) => {
            const data = canvas
              .getContext("2d")
              .getImageData(0, 0, canvas.width, canvas.height).data;
            let ink = 0;
            for (let i = 0; i < data.length; i += 4)
              if (data[i] < 220 || data[i + 1] < 220 || data[i + 2] < 220)
                ink++;
            return { width: canvas.width, height: canvas.height, ink };
          });
        assert.ok(
          await viewer
            .getByRole("button", { name: "Previous page", exact: true })
            .isDisabled(),
        );
        assert.ok(
          await viewer
            .getByText("Page 1 / " + (item.pages || 1), { exact: true })
            .isVisible(),
        );
        const first = await measure(1);
        assert.ok(first.width > 0 && first.height > 0);
        if (item.pages) {
          assert.ok(first.ink > 100);
          await viewer
            .getByRole("button", { name: "Next page", exact: true })
            .click();
          await rendered(2).waitFor({ timeout: 35000 });
          assert.ok(
            await viewer
              .getByRole("button", { name: "Next page", exact: true })
              .isDisabled(),
          );
          const second = await measure(2);
          assert.ok(second.ink > 100);
          await viewer
            .getByRole("button", { name: "Zoom in", exact: true })
            .click();
          await rendered(2).waitFor({ timeout: 35000 });
          const zoomed = await measure(2);
          assert.ok(Math.abs(zoomed.width / second.width - 1.25) < 0.01);
          assert.ok(zoomed.ink > second.ink);
          await viewer
            .getByRole("button", { name: "Previous page", exact: true })
            .click();
          await rendered(1).waitFor({ timeout: 35000 });
          await viewer
            .getByRole("button", { name: "Reset zoom", exact: true })
            .click();
          await rendered(1).waitFor({ timeout: 35000 });
        } else
          assert.ok(
            await viewer
              .getByRole("button", { name: "Next page", exact: true })
              .isDisabled(),
          );
        await viewer
          .getByRole("button", { name: "Full screen", exact: true })
          .click();
        assert.equal(await viewer.getAttribute("data-expanded"), "true");
        assert.match(
          await viewer
            .getByRole("link", { name: "Open in browser", exact: true })
            .getAttribute("href"),
          /^blob:/,
        );
      } else {
        try {
          await viewer.getByText(item.marker, { exact: true }).waitFor();
        } catch (error) {
          console.error(
            "Preview fixture failure",
            item.name,
            await viewer.allTextContents(),
            await row.allTextContents(),
          );
          throw error;
        }
      }
      if (item.sameSection)
        await viewer.getByText(item.sameSection, { exact: true }).waitFor();
      if (item.format === "xls")
        await viewer.getByText("12345", { exact: true }).waitFor();
      await viewer
        .getByRole("link", { name: "Download original", exact: true })
        .waitFor();
      if (
        item.mimeType === "application/pdf" ||
        item.localLegacy ||
        item.localRtf
      ) {
        const downloadPromise = page.waitForEvent("download");
        await viewer
          .getByRole("link", { name: "Download original", exact: true })
          .click();
        const download = await downloadPromise;
        assert.equal(download.suggestedFilename(), item.name);
        assert.deepEqual(readFileSync(await download.path()), item.buffer);
        console.log(
          item.localLegacy || item.localRtf
            ? "CP_CHATROOM_LOCAL_ORIGINAL_PASS"
            : "CP_CHATROOM_01F2_PDF_PASS",
          item.name,
          width,
          theme,
        );
      }
      if (item.next) {
        await viewer
          .getByRole("button", { name: "Next section", exact: true })
          .click();
        await viewer.getByText(item.next, { exact: true }).waitFor();
        if (item.format === "xls")
          await viewer.getByText("67890", { exact: true }).waitFor();
        await viewer
          .getByRole("button", { name: "Previous section", exact: true })
          .click();
        await viewer.getByText(item.marker, { exact: true }).waitFor();
      }
      await viewer
        .getByRole("button", { name: "Close preview", exact: true })
        .click();
      await viewer.waitFor({ state: "hidden" });
      console.log("CP_CHATROOM_01F_DOCUMENT_PASS", item.name, width, theme);
    }
    await imagePicker.setInputFiles({
      name: "fixture.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"><rect width="24" height="12" fill="blue"/><script>window.cpSvgExecuted=true</script></svg>',
      ),
    });
    await send.click();
    const svgRow = root
      .locator(".chatroom-message-row")
      .filter({ hasText: "Attachment: fixture.svg" });
    await svgRow
      .getByRole("button", { name: "Enlarge image", exact: true })
      .click();
    await page.waitForFunction(
      () =>
        document.querySelector(".chatroom-preview-dialog img")?.naturalWidth ===
        24,
    );
    assert.equal(await page.evaluate(() => window.cpSvgExecuted), undefined);
    await viewer
      .getByRole("button", { name: "Close preview", exact: true })
      .click();
    await viewer.waitFor({ state: "hidden" });
    const portableImages = [
      {
        name: "portable.heic",
        mime: "image/heic",
        fixture: "sample.heic",
        width: 64,
        height: 48,
      },
      {
        name: "portable.heif",
        mime: "image/heif",
        fixture: "sample.heic",
        width: 64,
        height: 48,
      },
      {
        name: "oriented.heic",
        mime: "image/heic",
        fixture: "oriented.heic",
        width: 48,
        height: 64,
      },
      { name: "malformed.heic", mime: "image/heic", invalid: true },

      {
        name: "portable.tiff",
        mime: "image/tiff",
        fixture: "sample.tiff",
        width: 64,
        height: 48,
      },
      {
        name: "deflate.tiff",
        mime: "image/tiff",
        fixture: "deflate.tiff",
        width: 64,
        height: 48,
      },
      {
        name: "unsupported.tiff",
        mime: "image/tiff",
        fixture: "unsupported.tiff",
        invalid: true,
      },
      {
        name: "oriented.tiff",
        mime: "image/tiff",
        fixture: "oriented.tiff",
        width: 1,
        height: 2,
      },
      { name: "malformed.tiff", mime: "image/tiff", invalid: true },
    ];
    for (const item of portableImages) {
      const buffer = !item.fixture
        ? Buffer.from("invalid portable image")
        : readFileSync(
            new URL(
              "./fixtures/chatroom-portable-images/" + item.fixture,
              import.meta.url,
            ),
          );
      await imagePicker.setInputFiles({
        name: item.name,
        mimeType: item.mime,
        buffer,
      });
      await send.click();
      const row = root.locator(".chatroom-message-row").filter({
        has: page.getByText("Attachment: " + item.name, { exact: true }),
      });
      await row
        .getByRole("button", { name: "Enlarge image", exact: true })
        .click();
      if (item.invalid) {
        await viewer
          .getByText(
            "This image cannot be converted locally. Download the original file.",
            { exact: true },
          )
          .waitFor();
      } else {
        await page.waitForFunction(
          ({ width, height }) => {
            const img = document.querySelector(".chatroom-preview-dialog img");
            return img?.naturalWidth === width && img?.naturalHeight === height;
          },
          { width: item.width, height: item.height },
          { timeout: 35000 },
        );
        const pixels = await viewer.locator("img").evaluate((img) => {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0);
          return [
            Array.from(ctx.getImageData(0, 0, 1, 1).data),
            Array.from(
              ctx.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data,
            ),
          ];
        });
        assert.ok(
          pixels[0][0] > 180 &&
            pixels[0][1] < 80 &&
            pixels[0][2] < 80 &&
            pixels[0][3] === 255,
          JSON.stringify(pixels),
        );
        assert.ok(
          pixels[1][1] > 130 &&
            pixels[1][0] < 80 &&
            pixels[1][2] < 120 &&
            pixels[1][3] === 255,
          JSON.stringify(pixels),
        );
        await viewer
          .getByRole("button", { name: "Zoom in", exact: true })
          .click();
        assert.equal(
          await viewer
            .locator(".chatroom-preview-body")
            .getAttribute("data-zoom"),
          "125",
        );
      }
      const downloadPromise = page.waitForEvent("download");
      await viewer
        .getByRole("link", { name: "Download original", exact: true })
        .click();
      const download = await downloadPromise;
      assert.equal(download.suggestedFilename(), item.name);
      assert.deepEqual(readFileSync(await download.path()), buffer);
      await viewer
        .getByRole("button", { name: "Close preview", exact: true })
        .click();
      await viewer.waitFor({ state: "hidden" });
      console.log("CP_CHATROOM_01F2_IMAGE_PASS", item.name, width, theme);
    }
    assert.deepEqual(conversionRequests, []);
    assert.ok(legacyWorkerRequests > 0, "Legacy worker was never loaded");
    console.log(
      "CP_CHATROOM_LOCAL_REVIEW_NO_CONVERSION_PASS",
      width,
      theme,
      legacyWorkerRequests,
    );
    assert.equal(stored.size, 3 + documents.length + 1 + portableImages.length);
    const saved = await page.evaluate(() => window.cpMediaFixture.state());
    root = await mount(saved);
    await root.locator(".chatroom-media-content").first().waitFor();
    assert.equal(
      await root.locator(".chatroom-media-content").count(),
      3 + documents.length + 1 + portableImages.length,
    );
    assert.equal(
      await root.evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );

    // Shared media must use the selected thread's signed history, never a
    // second per-attachment lookup. Move known attachments out of the first
    // 50-row page, using synthetic newer text messages.
    const newest = saved.at(-1);
    const newer = Array.from({ length: 55 }, (_, index) => ({
      ...newest,
      id: "50000000-0000-4000-8000-" + String(index + 1).padStart(12, "0"),
      sequence: saved.length + index + 1,
      body: "Newer text " + (index + 1),
      media: null,
    }));
    root = await mount([...saved, ...newer]);
    await root.getByText("Newer text 55", { exact: true }).waitFor();
    const openDetails = root.getByRole("button", {
      name: "Conversation details",
      exact: true,
    });
    await openDetails.click();
    const panel = root.getByRole("region", { name: "Shared media and files" });
    const historyBefore = await page.evaluate(() =>
      window.cpMediaFixture.historyReads(),
    );
    const requestsBefore = requests.length;
    await panel
      .getByRole("button", { name: "Media & files", exact: true })
      .click();
    await panel.getByText("0 loaded attachments", { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(() => window.cpMediaFixture.historyReads()),
      historyBefore,
    );
    assert.equal(requests.length, requestsBefore);
    await panel
      .getByRole("button", { name: "Load older messages", exact: true })
      .click();
    const count = saved.filter(
      (message) => message.media && !message.deletedAt,
    ).length;
    await panel
      .getByText(count + " loaded attachments", { exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(() => window.cpMediaFixture.historyReads()),
      historyBefore + 2,
    );
    const allRows = panel.locator(".chatroom-shared-media-item");
    assert.equal(await allRows.count(), Math.min(count, 30));
    if (count > 30) {
      await panel
        .getByRole("button", {
          name: "Show more loaded attachments",
          exact: true,
        })
        .click();
      assert.equal(await allRows.count(), Math.min(count, 60));
      assert.equal(
        await page.evaluate(() => window.cpMediaFixture.historyReads()),
        historyBefore + 2,
      );
    }
    const imageCount = saved.filter(
      (message) =>
        message.media &&
        (message.media.kind === "image" ||
          /^(image|video)\//.test(message.media.contentType)),
    ).length;
    await panel
      .getByRole("button", { name: "Photos & videos", exact: true })
      .click();
    await panel
      .getByText(
        imageCount +
          (imageCount === 1 ? " loaded attachment" : " loaded attachments"),
        { exact: true },
      )
      .waitFor();
    await panel
      .getByRole("button", { name: "Go to attachment pixel.png", exact: true })
      .waitFor();
    assert.equal(
      await panel
        .getByRole("button", {
          name: "Go to attachment fixture.txt",
          exact: true,
        })
        .count(),
      0,
    );
    await panel.getByRole("button", { name: "Voice", exact: true }).click();
    await panel.getByText("1 loaded attachment", { exact: true }).waitFor();
    await panel.getByRole("button", { name: "Files", exact: true }).click();
    const fileCount = count - imageCount - 1;
    await panel
      .getByText(
        fileCount +
          (fileCount === 1 ? " loaded attachment" : " loaded attachments"),
        { exact: true },
      )
      .waitFor();
    const historyAfter = await page.evaluate(() =>
      window.cpMediaFixture.historyReads(),
    );
    const originalFile = saved.find(
      (message) => message.media?.name === "fixture.txt",
    );
    await panel
      .getByRole("button", {
        name: "Go to attachment fixture.txt",
        exact: true,
      })
      .click();
    await panel.waitFor({ state: "hidden" });
    const originalRow = root.locator("#chatroom-message-" + originalFile.id);
    await originalRow.waitFor();
    await page.waitForFunction(
      (id) => document.activeElement?.id === "chatroom-message-" + id,
      originalFile.id,
    );
    assert.equal(
      await page.evaluate(() => window.cpMediaFixture.historyReads()),
      historyAfter,
    );
    await originalRow
      .getByRole("button", { name: "Load attachment", exact: true })
      .click();
    const exactDownload = page.waitForEvent("download");
    await originalRow
      .getByRole("link", { name: "Download", exact: true })
      .click();
    assert.deepEqual(
      readFileSync(await (await exactDownload).path()),
      file.buffer,
    );
    assert.equal(await page.evaluate(() => window.cpMediaFixture.calls()), 0);
    // Exercise the opposite theme at the same viewport without a remount.
    await page.evaluate(
      (nextTheme) =>
        document.documentElement.setAttribute(
          "data-aps-monday-theme",
          nextTheme,
        ),
      theme === "light" ? "dark" : "light",
    );
    await openDetails.click();
    await panel
      .getByRole("button", { name: "Media & files", exact: true })
      .click();
    await panel
      .getByText(count + " loaded attachments", { exact: true })
      .waitFor();
    assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth));
    assert.equal(
      await page.evaluate(() => window.cpMediaFixture.historyReads()),
      historyAfter,
    );
    await root
      .getByRole("button", { name: "Close details", exact: true })
      .click();
    console.log("CP_CHATROOM_SHARED_MEDIA_BROWSER_PASS", width, theme, count);
    assert.deepEqual(errors, []);
    console.log("CP_CHATROOM_01F_PREVIEW_BROWSER_PASS", width, theme);
    console.log("CP_CHATROOM_01E_MEDIA_BROWSER_PASS", width, theme);
    passed++;
    await page.close();
  }
  assert.equal(passed, 2);
} finally {
  await browser.close();
}
