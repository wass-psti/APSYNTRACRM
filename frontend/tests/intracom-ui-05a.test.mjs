import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const nativePortal = read("../apps/Intracom/ui/NativePortal.js");
const nativeEntry = read("../apps/Intracom/native-portal.js");
const contracts = read("../apps/Intracom/contracts.js");
const app = read("../apps/Intracom/ui/IntracomApp.js");
const host = read("../intracom-host.js");
const builder = read("../../scripts/build-intracom-react-host.mjs");
const gotrue = read("../../scripts/intracom-native-gotrue.mjs");
const workflow = read("../../.github/workflows/cp-ic-crm-03a-persistence.yml");
const activation = read(
  "../../docs/CP-CRM-RELEASE-COORDINATION-01B-INTRACOM-ACTIVATION.md",
);

test("native portal is rendered by the shared React host and existing repository", () => {
  assert.match(app, /NativePortal/);
  assert.match(nativePortal, /export function NativePortal/);
  assert.match(nativePortal, /createIntracomRepository/);
  assert.match(nativePortal, /repository\.submit/);
  assert.match(nativeEntry, /export \{ NativePortal \}/);
  assert.match(nativePortal, /from "\.\.\/contracts\.js"/);
  assert.match(contracts, /export const TYPES/);
  assert.match(contracts, /export const PRIORITIES/);
  assert.match(contracts, /export const STATUSES/);
  assert.match(contracts, /export const OUTCOMES/);
  assert.doesNotMatch(
    nativePortal,
    /\.innerHTML|dangerouslySetInnerHTML|localStorage|createDemoStorage|DEMO_ACTOR|mountNativeIntracom/,
  );
  assert.doesNotMatch(
    host,
    /import\("\.\/apps\/Intracom\/native-portal\.js"\)/,
  );
  assert.match(host, /INTRACOM_NATIVE_ENABLED = false/);
});

test("all existing native lifecycle commands have matching React entry points", () => {
  const actions = [
    "create",
    "edit",
    "reply",
    "hide-reply",
    "update",
    "transfer",
    "request-close",
    "close",
    "request-reopen",
    "reopen",
    "pin",
  ];
  for (const action of actions) {
    assert.ok(
      nativePortal.includes('submitForm("' + action + '"') ||
        nativePortal.includes('kind: "' + action + '"') ||
        nativePortal.includes('mutate("' + action + '"'),
      "Missing native UI action: " + action,
    );
  }
  assert.match(nativePortal, /requestId: globalThis\.crypto\.randomUUID\(\)/);
  assert.match(nativePortal, /pendingRef\.current\.command/);
  assert.match(nativePortal, /Retry the unchanged submission/);
  assert.match(nativePortal, /data-native-target/);
  assert.match(nativePortal, /const ownerField = \(prefix\)/);
  assert.doesNotMatch(nativePortal, /submitIcon: "filter"/);
});

test("production native activation remains separate from the frontend integration", () => {
  assert.match(host, /INTRACOM_NATIVE_ENABLED = false/);
  assert.match(host, /load = \(\) => Promise\.resolve\(null\)/);
  assert.match(builder, /intracom_submit_v1/);
  assert.ok(
    builder.includes("assert.doesNotMatch(bundle, /mountNativeIntracom/)"),
  );
  assert.match(workflow, /cp-intracom-ui-05a-react-native-20261208/);
  assert.match(gotrue, /INTRACOM_REAL_GOTRUE_NATIVE_BROWSER_PASS/);
  for (const viewport of [
    "desktop",
    "tablet-portrait",
    "tablet-landscape",
    "mobile",
  ]) {
    assert.ok(
      gotrue.includes("name:'" + viewport + "'"),
      "Missing viewport: " + viewport,
    );
  }
  assert.match(gotrue, /light\/dark theme parity/);
  assert.match(gotrue, /INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS/);
  for (const surface of [
    "discussion-feed",
    "new-thread",
    "thread-detail",
    "department-workspaces",
    "daily-toolbox",
    "management-reports",
  ]) {
    assert.ok(
      gotrue.includes("name:'" + surface + "'"),
      "Missing responsive acceptance surface: " + surface,
    );
  }
  assert.match(activation, /CP-INTRACOM-UI-05A/);
});

test("the four approved SQL candidates remain byte-for-byte unchanged", () => {
  const candidates = [
    {
      path: "../../supabase/migration-candidates/intracom-core-persistence.sql",
      bytes: 19685,
      sha256:
        "2b612356376d39643c49c5e3db6924195f829d70a929ad74a9137a9a1bd6a9b9",
    },
    {
      path: "../../supabase/migration-candidates/intracom-core-read.sql",
      bytes: 14229,
      sha256:
        "783cb6f0e042c17827caadc93b368978d226e2d7e6d0971953e3d429ab786688",
    },
    {
      path: "../../supabase/migration-candidates/intracom-signed-rpc.sql",
      bytes: 14707,
      sha256:
        "f819269bbc690387ea149a392710b5b025b5869734d65496a74f5151628d8bfe",
    },
    {
      path: "../../supabase/migration-candidates/intracom-directory-reconciliation.sql",
      bytes: 6163,
      sha256:
        "5eb16470b1ccaacb1c70f7e676e4b12ee5a903ff4865d4d37b6e0fff024a3bae",
    },
  ];
  for (const candidate of candidates) {
    const content = readFileSync(new URL(candidate.path, import.meta.url));
    assert.equal(
      content.byteLength,
      candidate.bytes,
      candidate.path + " byte length",
    );
    assert.equal(
      createHash("sha256").update(content).digest("hex"),
      candidate.sha256,
      candidate.path + " fingerprint",
    );
  }
});
