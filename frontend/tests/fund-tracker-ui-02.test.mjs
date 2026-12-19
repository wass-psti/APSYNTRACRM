import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Fund Tracker overview keeps its supported tracker controls", () => {
  const overview = read("apps/FundTracker/react-ui/Overview.tsx");
  for (const token of [
    'from "lucide-react"',
    "frt-ui-dialog",
    "frt-finance-refresh",
    "frt-finance-filter-status",
    "Bulk Import",
    "Export",
    "Liquidation Deadlines",
    "frt-alert-banner",
    "Notifications",
    "Archive Storage",
  ]) {
    assert.ok(overview.includes(token), token);
  }
  assert.match(overview, /from "lucide-react"/);
  assert.doesNotMatch(overview, /from ["']solid-js/);
  assert.ok(
    overview.indexOf("data-frt-solid-deadline-alert") <
      overview.indexOf("frt-ref-hero"),
  );
});

test("React registry and filters preserve the signed controller form contract", () => {
  const registry = read("apps/FundTracker/react-ui/Registry.tsx");
  const filters = read("apps/FundTracker/react-ui/RegistryFilters.tsx");
  for (const token of [
    "data-frt-search-form",
    'name="list"',
    'name="in"',
    'name="search"',
    'name="status"',
    'name="filing"',
    'name="from"',
    'name="to"',
    "frt-finance-filter-reset",
    "frt-finance-detail",
    "frt-filing-toggle",
    "frt-finance-page",
    "data-frt-solid-table",
    "data-frt-register-archive",
  ]) {
    assert.ok(registry.includes(token) || filters.includes(token), token);
  }
  assert.match(registry, /from "lucide-react"/);
  assert.match(filters, /from "lucide-react"/);
  assert.doesNotMatch(registry + filters, /from ["']solid-js/);
  assert.match(filters, /value=\{search\}/);
  assert.match(filters, /setSearch\(event\.currentTarget\.value\)/);

  const css = read("apps/FundTracker/ui/styles.css");
  assert.match(css, /repeat\(auto-fit,minmax\(min\(100%,150px\),1fr\)\)/);
  assert.match(css, /container-type:inline-size/);
  assert.match(css, /frt-register-archive \.frt-archive-header/);
  assert.doesNotMatch(css, /tailwindcss\/preflight/);

  const mount = read("apps/FundTracker/ui/mount.tsx");
  assert.match(mount, /createStore/);
  assert.match(mount, /solid-js\/web/);
  assert.doesNotMatch(mount, /from ["']react|react-dom/);
  assert.match(
    read("fund-tracker-solid-host.js"),
    /fund-tracker-solid-host\.css\?v=/,
  );
});
