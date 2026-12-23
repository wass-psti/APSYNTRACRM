import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { inspectStaticModuleGraph } from "../../scripts/priority5f-module-graph.mjs";

test("shared startup imports resolve to a single browser URL per source file", () => {
  // The existing graph counts files. Browsers also use the query string
  // when deciding whether to fetch and evaluate a module again.
  const shared = [
    "action-menu-experience.js",
    "apps/Intracom/native-repository.js",
    "frt-request-wizard.js",
    "fueltrack-v3-application.js",
    "fueltrack-v3-domain-client.js",
    "fueltrack-v3-signed-views.js",
    "native-access-policy.js",
    "time-tracker-native.js",
    "tradelink-domain-client.js",
    "user-role-management.js",
    "workspace-ui.js",
  ];
  const urls = new Map(shared.map((name) => ["/frontend/" + name, new Set()]));
  const { modules } = inspectStaticModuleGraph();
  for (const file of modules) {
    const source = readFileSync(file, "utf8");
    const parent = new URL(file, "https://example.invalid/");
    for (const match of source.matchAll(/\bfrom\s*["'](\.[^"'\n]+)["']/g)) {
      const url = new URL(match[1], parent);
      urls.get(url.pathname)?.add(url.href);
    }
  }
  for (const [path, references] of urls) {
    assert.equal(
      references.size,
      1,
      path + " resolved to " + [...references].join(", "),
    );
  }
});
