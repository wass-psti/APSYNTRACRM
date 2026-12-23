import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

const components = read("../apps/Intracom/ui/components.js");
const demoPortal = read("../apps/Intracom/ui/DemoPortal.js");
const portalStyles = read("../apps/Intracom/ui/portal.css");
const host = read("../intracom-host.js");
const nativeRepository = read("../apps/Intracom/native-repository.js");

test("INTRACOM exposes a reusable Lucide SVG icon component", () => {
  assert.match(components, /export function Icon\(/);
  assert.match(components, /strokeLinecap: "round"/);
  assert.match(components, /strokeLinejoin: "round"/);

  const requiredIcons = [
    "messages-square",
    "calendar-days",
    "building",
    "file-plus",
    "bell",
    "chart-no-axes-column-increasing",
    "settings",
    "arrow-left",
    "chevron-right",
    "bookmark",
    "volume-x",
    "pin",
    "pin-off",
    "send",
    "paperclip",
    "at-sign",
    "reply",
    "clock",
    "circle-check",
    "arrow-left-right",
    "pencil",
    "flag",
    "rotate-ccw",
    "eye-off",
    "activity",
    "inbox",
    "arrow-up-right",
    "message-square",
    "plus",
    "circle-dot",
    "users",
  ];

  for (const name of requiredIcons) {
    assert.ok(
      components.includes('"' + name + '": [') ||
        components.includes(name + ": ["),
      "The Lucide icon registry must include " + name + ".",
    );
  }
});

test("thread detail renders the original post, replies and lifecycle in one chronological timeline", () => {
  assert.match(demoPortal, /ic-activity-timeline/);
  assert.match(demoPortal, /timelineEvents = \[\.\.\.thread\.history\]/);
  assert.match(demoPortal, /event\.kind === "Published"/);
  assert.match(demoPortal, /event\.kind === "Reply"/);
  assert.match(demoPortal, /event\.kind === "Edited"/);
  assert.match(demoPortal, /descriptionAfterRevision\(thread, event\)/);
  assert.match(demoPortal, /thread\.revisions\[0\]\?\.body \|\| thread\.body/);
  assert.match(demoPortal, /thread\.replies\.find/);
  assert.match(demoPortal, /formatDateTime\(event\.at\)/);
  assert.match(demoPortal, /data-ic-target": event\.id/);
  assert.match(demoPortal, /Description revisions and resolution history/);
});

test("reply composer keeps per-actor, per-thread drafts until a successful reply", () => {
  assert.match(demoPortal, /const \[replyDrafts, setReplyDrafts\] = useState\(\{\}\)/);
  assert.match(demoPortal, /actorId \+ ":" \+ threadId/);
  assert.match(
    demoPortal,
    /updateReplyDraftField\(\s*thread\.id,\s*actor,\s*"body"/,
  );
  assert.match(demoPortal, /submitIcon: "send"/);
  assert.match(demoPortal, /Reply posted in this synthetic demo session/);
  assert.match(demoPortal, /delete next\[actor \+ ":" \+ selectedThread\.id\]/);
  assert.match(demoPortal, /Quote reply/);
  assert.match(demoPortal, /Mention demo participant/);
  assert.match(demoPortal, /Demo reference only; no file is uploaded/);
});

test("thread detail retains the existing workflow actions without adding role gates", () => {
  for (const action of [
    'handleSubmit("update", event)',
    'handleSubmit("transfer", event)',
    'handleSubmit("request-close", event)',
    'handleSubmit("close", event)',
    'handleSubmit("request-reopen", event)',
    'handleSubmit("reopen", event)',
  ]) {
    assert.ok(demoPortal.includes(action), "Missing workflow action: " + action);
  }
  assert.match(demoPortal, /ic-reopen-owner/);
  assert.match(demoPortal, /ic-reopen-date/);
});

test("thread timeline and composer have responsive tablet and mobile styling", () => {
  assert.match(portalStyles, /\.ic-activity-timeline/);
  assert.match(portalStyles, /\.ic-timeline-item__panel/);
  assert.match(portalStyles, /\.ic-reply-composer__toolbar/);
  assert.match(portalStyles, /@media \(max-width: 980px\)/);
  assert.match(portalStyles, /@media \(max-width: 640px\)/);
});

test("native persistence is enabled without changing the existing detail/command RPC contract", () => {
  assert.match(host, /export const INTRACOM_NATIVE_ENABLED = true/);
  assert.match(nativeRepository, /intracom_detail_v1/);
  assert.match(nativeRepository, /intracom_submit_v1/);
  assert.match(nativeRepository, /intracom-directory-v1/);
});

test("worker browser acceptance waits for fonts and honors reduced motion before UI clicks", () => {
  const browserAcceptance = read("../../scripts/cp-intracom-ui-04a-worker-browser.mjs");
  assert.match(browserAcceptance, /reducedMotion:\s*"reduce"/);
  assert.match(browserAcceptance, /page\.evaluate\(\(\) => document\.fonts\.ready\)/);
  assert.match(browserAcceptance, /\.locator\('button\[aria-label="IC-0001 · Site survey information missing"\]'\)\s*\.click\(\)/);
});
