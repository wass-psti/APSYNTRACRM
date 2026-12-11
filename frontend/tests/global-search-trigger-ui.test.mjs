import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("frontend/app.js", "utf8");
const css = readFileSync("frontend/global-search.css", "utf8");
const controller = readFileSync("frontend/global-search.js", "utf8");

test("global search is a visible, accessible shell action with a Lucide search glyph", () => {
  const start = app.indexOf('class="aps-global-search-trigger"');
  assert.ok(start >= 0, "The shared topbar must expose the global search action.");
  const end = app.indexOf("</button>", start);
  assert.ok(end > start, "The search action must have a complete button element.");
  const markup = app.slice(start, end);
  assert.doesNotMatch(markup, /\shidden(?:\s|>)/);
  assert.match(markup, /overviewIcon\('search'\)/);
  assert.match(markup, /aps-global-search-trigger-label/);
  assert.match(markup, /data-global-search-key/);
  assert.match(markup, /aria-label="Search APSYNTRA CRM"/);
  assert.match(controller, /button\.querySelector\('\[data-global-search-key\]'\)/);
});

test("the search trigger has compact mobile behavior and visible keyboard affordance", () => {
  assert.match(css, /#app \.topbar \.aps-global-search-trigger/);
  assert.match(css, /\.aps-global-search-trigger-icon \.overview-svg-icon/);
  assert.match(css, /aps-global-search-trigger kbd/);
  assert.match(css, /@media \(max-width: 900px\)/);
  assert.match(css, /aps-global-search-trigger-label/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("light and dark search palette tokens are shared by the React and fallback presentations", () => {
  for (const token of [
    "--crm-global-search-surface",
    "--crm-global-search-ink",
    "--crm-global-search-muted",
    "--crm-global-search-border",
    "--crm-global-search-hover",
    "--crm-global-search-accent"
  ]) assert.match(css, new RegExp(token));
  assert.match(css, /html\[data-aps-monday-theme="dark"\]/);
  assert.match(css, /--crm-global-search-input: #0f1928/);
  assert.match(css, /--crm-global-search-footer: #101a2a/);
  assert.match(css, /Palette variables must live on the body-level overlay/);
  assert.match(css, /html\[data-aps-monday-theme="dark"\] \.aps-global-search-backdrop\s*\{\s*--crm-global-search-surface/);
});
