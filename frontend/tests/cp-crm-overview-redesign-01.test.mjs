import test from "node:test";
import assert from "node:assert/strict";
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
test("Overview has a search-first launch header and separate app and board panels", () => {
  assert.ok(start >= 0 && end > start);
  assert.match(renderer, /class="aps-overview" data-overview-design/);
  assert.match(renderer, /class="[^"]*\boverview-hero-art\b[^"]*"/);
  assert.match(renderer, /class="dash-board-icon"/);
  assert.match(renderer, /boardIcon\(board\)/);
  assert.match(renderer, /Welcome to APSYNTRA CRM, /);
  assert.doesNotMatch(renderer, /overview-wave|👋/);
  const headerEnd = renderer.indexOf("</section>");
  assert.ok(renderer.indexOf("dashboardSearch()") < headerEnd);
  const directory = renderer.indexOf('class="overview-directory"');
  const apps = renderer.indexOf("dashboardApps()");
  const boards = renderer.indexOf('class="overview-board-section"');
  const stats = renderer.indexOf('class="stat-grid overview-stat-grid');
  assert.ok(
    headerEnd < directory &&
      directory < apps &&
      apps < boards &&
      boards < stats,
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
  assert.doesNotMatch(
    renderer,
    /Workspace essentials|overview-essentials|FOUNDATION/,
  );
  assert.match(app, /roleConfig\.bootstrapVerified\(\)/);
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
