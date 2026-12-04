import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import {
  STYLE_BUNDLE,
  STYLE_SOURCES,
} from "../../scripts/priority5-style-manifest.mjs";
import { generateStyleBundle } from "../../scripts/build-priority5-styles.mjs";

const app = readFileSync("frontend/app.js", "utf8");
const bundle = readFileSync(STYLE_BUNDLE, "utf8");
const index = readFileSync("index.html", "utf8");
const start = app.indexOf("function overview(){");
const end = app.indexOf("function boardsPage(){", start);
const renderer = app.slice(start, end);
// CP-SHELL-02 (2026-12-04): baseline re-approved by the product owner for the
// dashboard redesign (search, applications grid, all-board search results).
const approvedBaselineRendererHash =
  // CP-SHELL-04 (2026-12-04): owner-approved centred "Welcome to APSYNTRA CRM" hero.
  "1118a368d84f347c41677e993ee52c048371204a4306d0198c7a4a06995c3bcd";

test("Overview renderer exactly matches the approved original UI baseline", () => {
  assert.ok(start >= 0 && end > start);
  const hash = createHash("sha256").update(renderer).digest("hex");
  assert.equal(hash, approvedBaselineRendererHash);
  assert.ok(renderer.includes('return `\<div class="aps-overview">'));
  assert.match(renderer, /class="overview-hero-art"/);
  assert.doesNotMatch(renderer, /overview-wave|??/);
  assert.match(
    renderer,
    /Welcome to APSYNTRA CRM, `\+e\(name\(\)\.split\(' '\)\[0\]\)\+`!/,
  );
  assert.doesNotMatch(
    renderer,
    /overview-dashboard|overview-metrics-section|overview-board-list/,
  );
});

test("baseline Overview keeps live board totals, role context and existing actions", () => {
  assert.match(
    renderer,
    /state\.boards\.filter\(board=>!isStandaloneApplicationBoard\(board\)\)/,
  );
  assert.match(
    renderer,
    /visibleBoards\.reduce\(\(a,b\)=>a\+\(Number\(b\.item_count\)\|\|0\),0\)/,
  );
  assert.match(
    renderer,
    /signedCrmRoleLabel\(state\.crmRoleSnapshot,state\.context\)/,
  );
  assert.match(
    renderer,
    /workspaceRelationLabel\(state\.workspaceRelationSnapshot,state\.context\)/,
  );
  for (const action of [
    'data-action=\\"refresh\\"',
    'data-action=\\"new-board\\"',
  ]) {
    assert.ok(renderer.includes(action.replaceAll("\\", "")));
  }
  assert.match(renderer, /recent\.map\(boardCard\)/);
  assert.match(renderer, /state\.roleVerified===true/);
  assert.match(renderer, /Workspace essentials/);
});

test("restored CSS bundle excludes both superseded redesign layers and remains deterministic", () => {
  assert.ok(STYLE_SOURCES.includes("frontend/overview-experience.css"));
  assert.ok(STYLE_SOURCES.includes("frontend/board-overhaul-experience.css"));
  assert.equal(
    STYLE_SOURCES.includes("frontend/crm-complete-design-system.css"),
    false,
  );
  assert.equal(
    STYLE_SOURCES.includes("frontend/board-uiverse-overhaul.css"),
    false,
  );
  assert.equal(bundle, generateStyleBundle());
  assert.doesNotMatch(
    bundle,
    /\/\* frontend\/(?:crm-complete-design-system|board-uiverse-overhaul)\.css \*\//,
  );
  assert.match(
    index,
    /apsyntra-styles\.bundle\.css\?v=(?:cp-crm-ui-restore-01|cp-mobile-workspace-switch-01)/,
  );
  assert.equal(existsSync("frontend/crm-complete-design-system.css"), true);
  assert.equal(existsSync("frontend/board-uiverse-overhaul.css"), true);
});

test("mobile launcher and subsequent TimeTracker visual features remain in the bundle", () => {
  for (const source of [
    "frontend/mobile-home.css",
    "frontend/apps/TimeTracker/time-tracker-add-department-modal.css",
    "frontend/apps/TimeTracker/time-tracker-ojt.css",
  ]) {
    assert.ok(
      STYLE_SOURCES.includes(source),
      `Missing preserved feature style ${source}`,
    );
  }
  assert.match(index, /frontend\/mobile-home\.js/);
  assert.ok(bundle.includes("/* frontend/mobile-home.css */"));
  assert.ok(
    bundle.includes(
      "/* frontend/apps/TimeTracker/time-tracker-add-department-modal.css */",
    ),
  );
  assert.ok(
    bundle.includes("/* frontend/apps/TimeTracker/time-tracker-ojt.css */"),
  );
});
