import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Fund Tracker dashboard uses SolidJS components and preserves supported tracker controls", () => {
  const overview = read("apps/FundTracker/ui/components/FundTrackerOverview.tsx");
  for (const token of ["FundTrackerIcon","frt-ui-dialog","frt-finance-refresh","frt-finance-filter-status","Bulk Import","Export","Liquidation deadlines","frt-alert-banner","frt-batch-liquidate"]) assert.ok(overview.includes(token), token);
  assert.match(overview, /from "solid-js"/);
  assert.match(overview, /var\(--frt-ui-complete/);
  assert.match(overview, /var\(--frt-ui-progress/);
  assert.match(overview, /var\(--frt-ui-pending/);
  assert.doesNotMatch(overview, /from ["']react|lucide-react/);
  assert.ok(overview.indexOf("data-frt-solid-deadline-alert") < overview.indexOf('class="frt-ref-hero"'));
  assert.ok(overview.lastIndexOf("FundTrackerLiquidationAging result") > overview.indexOf('class="frt-ref-analytics"'));
  assert.doesNotMatch(overview, /Archive Storage|Notifications/);
});

test("responsive filters preserve the existing signed controller form contract", () => {
  const registry = read("apps/FundTracker/ui/components/FundTrackerRegistry.tsx");
  for (const token of ["data-frt-search-form",'name="list"','name="in"','name="search"','name="status"','name="filing"','name="from"','name="to"',"frt-finance-filter-reset","frt-finance-detail","frt-filing-toggle","frt-finance-page","data-frt-solid-table","data-frt-register-archive"]) assert.ok(registry.includes(token), token);
  assert.match(registry, /from "solid-js"/);
  assert.doesNotMatch(registry, /from ["']react|lucide-react/);
  const css = read("apps/FundTracker/ui/styles.css");
  assert.match(css, /repeat\(auto-fit,minmax\(min\(100%,150px\),1fr\)\)/);
  assert.match(css, /container-type:inline-size/);
  assert.match(css, /frt-register-archive \.frt-archive-header/);
  assert.doesNotMatch(css, /tailwindcss\/preflight/);
  const mount = read("apps/FundTracker/ui/mount.tsx");
  assert.match(mount, /createStore/);
  assert.match(mount, /solid-js\/web/);
  assert.doesNotMatch(mount, /from ["']react|react-dom/);
  assert.match(read("fund-tracker-solid-host.js"), /fund-tracker-solid-host\.css\?v=/);
});
