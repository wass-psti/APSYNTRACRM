// Add application ownership and explicit control families to the 01A candidate index.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { WORK_MANAGEMENT_APPLICATIONS as apps } from "../frontend/workspace-application-ownership.js";

const owners = {
  "fm1-ticketing": /^fm1\b/,
  timetracker: /^(apps\/TimeTracker\/|time-tracker\b)/,
  frt: /^(apps\/FundTracker\/|frt-|fund-tracker\b)/,
  fueltrack: /^(apps\/FuelTrack\/|fueltrack\b)/,
  tradelink: /^(apps\/TradeLink\/|tradelink\b)/,
  "paseo-de-lomboy": /^(apps\/Paseo\/|paseo\b)/,
  talkbox: /^talkbox\b/,
  chatroom: /^(apps\/Chatroom\/|chatroom\b)/,
  fueltrans: /^fueltrans\b/,
  tools: /^(apps\/ToolTraceability\/|tool-traceability\b)/,
  orders: /^(apps\/OrderIntake\/|order-intake\b)/,
  evaluation: /^(apps\/EmployeeEvaluation\/|employee-evaluation\b)/,
  materials: /^(apps\/MaterialSourcing\/|material-sourcing\b)/,
  "daily-department-activity":
    /^(apps\/DailyDepartmentActivity\/|daily-department-activity\b)/,
  intracom: /^(apps\/Intracom\/|intracom\b)/,
  inventory: /^(packages\/wass-psti-inventory\/|inventory\b)/,
  "project-leads": /^(apps\/ProjectLeads\/|project-leads\b)/,
  raffle: /^apps\/GrandRaffle\//,
  board: /^board\//,
};
const boardApps = apps.filter((app) => app.routeKind === "board");
const directApps = apps.filter((app) => app.routeKind !== "board");
for (const app of directApps) {
  if (!Object.hasOwn(owners, app.id))
    throw new Error("Unmapped application " + app.id);
}

function ownerOf(path) {
  if (path.startsWith("integrations/material-sourcing/")) return "reference";
  const file = path.replace(/^frontend\//, "");
  if (
    /^board\/acceptance\/|^workspace-b[23]-|^ws02d-staging-signin\.html$|^tradelink-.*-acceptance\.js$/.test(
      file,
    )
  )
    return "fixture";
  for (const [owner, pattern] of Object.entries(owners)) {
    if (pattern.test(file)) return owner;
  }
  return "crm";
}

const families = [
  [
    "Text and text areas",
    /<textarea\b|['"]textarea['"]|<input\b(?![^>]*\btype\s*=\s*['"](?:file|date|time|number|range|radio|checkbox|month|week|datetime-local|submit|hidden|reset|button)['"])|['"]input['"]/i,
  ],
  [
    "Menus and selects",
    /<(?:native)?select\b|['"]select['"]|aria-haspopup|<summary|\brole\s*[:=]\s*['"]menu|dropdown|<details/i,
  ],
  [
    "Search",
    /\btype\s*[:=]\s*['"]search|\brole\s*[:=]\s*['"]search|search-?(?:bar|input|field|box)|global-?search|['"]search [^'"]+['"]/i,
  ],
  [
    "Autocomplete and command palette",
    /combobox|autocomplete|typeahead|command-?palette|search-?palette|aria-activedescendant/i,
  ],
  [
    "Single and multiple selection",
    /<(?:native)?select\b|['"]select['"]|listbox|multi-?select|aria-selected|\brole\s*[:=]\s*['"]option/i,
  ],
  [
    "Dates and calendars",
    /\btype\s*[:=]\s*['"](?:time|date|month|week|datetime-local)|date-?picker|calendar-?(?:grid|day|input)/i,
  ],
  [
    "Numbers, currency and percentages",
    /inputmode\s*[:=]\s*['"](?:numeric|decimal)|\btype\s*[:=]\s*['"](?:number|range)|(?:currency|percent|amount)-?input/i,
  ],
  [
    "Checkboxes, radios and toggles",
    /radio|checkbox|aria-checked|\brole\s*[:=]\s*['"]switch|aria-pressed/i,
  ],
  [
    "Uploads and attachments",
    /\btype\s*[:=]\s*['"]file|file-?(?:input|upload|picker)|attachment-?(?:input|button)/i,
  ],
  [
    "Validation and feedback",
    /aria-invalid|aria-errormessage|aria-live|\brole\s*[:=]\s*['"](?:alert|status)|setCustomValidity|aria-busy|\brequired\b/i,
  ],
  [
    "Filters, sorting and pagination",
    /aria-sort|pagination|page-?controls|onPageChange|onSortChange|onFilterChange|sort-?button|filter-?(?:input|select|button)|data-(?:filter|sort|page)/i,
  ],
  [
    "Other form actions and editors",
    /<form\b|\btype\s*[:=]\s*['"](?:submit|reset)|<button\b|\brole\s*[:=]\s*['"]button|contenteditable|\b(?:h|createElement|jsx)\(\s*['"](?:button|form)['"]/i,
  ],
];

const index = execFileSync(
  process.execPath,
  ["scripts/cp-crm-ui-components-01a-inventory.mjs"],
  {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  },
);
const counts = new Map();
const evidence = new Map();
const rows = [];
const indexed = new Map();
for (const row of index.trimEnd().split("\n").slice(1)) {
  const [path, line, markers] = row.split(",");
  if (!markers) throw new Error("Invalid inventory row " + row);
  if (!indexed.has(path)) indexed.set(path, new Map());
  indexed.get(path).set(Number(line), markers);
}

for (const [path, candidates] of indexed) {
  const owner = ownerOf(path);
  const lines = readFileSync(path, "utf8").split("\n");
  lines.forEach((source, i) => {
    const line = i + 1;
    const markers = candidates.get(line);
    // Recover element factories and property assignments absent from 01A.
    if (
      !markers &&
      !/\b(?:h|createElement|jsx)\(\s*['"](?:button|form)['"]|\b(?:type|role|inputmode)\s*[:=]\s*['"]|aria-selected|onPageChange|onSortChange|onFilterChange|page-?controls|aria-activedescendant/i.test(
        source,
      )
    )
      return;
    const matches = [];
    families.forEach(([, pattern], family) => {
      if (pattern.test(source)) matches.push(family + 1);
    });
    if (!markers && !matches.length) return;
    if (!counts.has(owner)) {
      counts.set(
        owner,
        families.map(() => 0),
      );
      evidence.set(
        owner,
        "[" +
          path.split("/").pop() +
          " L" +
          line +
          "](../" +
          path +
          "#L" +
          line +
          ")",
      );
    }
    for (const id of matches) counts.get(owner)[id - 1]++;
    rows.push(
      [
        owner,
        path,
        line,
        markers || "supplement",
        matches.join("|") ||
          (/type=["']hidden["']/i.test(source)
            ? "hidden"
            : /inputmode/i.test(source)
              ? "attribute-helper"
              : "review"),
      ].join(","),
    );
  });
}

if (process.argv.includes("--csv")) {
  console.log(["owner,path,line,markers,families", ...rows].join("\n"));
} else {
  const headings = families.map((_, i) => i + 1);
  const table = [
    ["Source", ...headings, "Example"],
    Array(families.length + 2).fill("---"),
  ];
  function add(id, label) {
    table.push([
      label,
      ...(counts.get(id) ?? families.map(() => 0)),
      evidence.get(id) ?? "Review",
    ]);
  }
  add("crm", "CRM and shared files");
  for (const app of apps) {
    add(
      app.routeKind === "board" ? "board" : app.id,
      app.label + (app.routeKind === "board" ? " (shared)" : ""),
    );
  }
  add("raffle", "Grand Raffle");
  add("fixture", "Fixtures and probes");
  add("reference", "Reference copy");

  console.log(
    [
      "# CP-CRM-UI-COMPONENTS-01B · Application control inventory",
      "",
      "Run `node scripts/cp-crm-ui-components-01b-coverage.mjs` at the repository root for the current matrix. Append `--csv` for the full owner, path, line, 01A markers and family IDs. The script reads tracked paths and current working files. Review unclassified lines marked `review` manually. Hidden submission values and input mode helpers are labeled separately.",
      "",
      rows.length +
        " candidate lines in " +
        indexed.size +
        " source files, including 01A markers and supplemental element factories and property assignments in those same files. Sources are mapped across the CRM, " +
        apps.length +
        " registered applications and the standalone raffle. Counts are matching lines per family. A single line may contain several controls or match multiple columns.",
      "",
      ...table.map((row) => "| " + row.join(" | ") + " |"),
      "",
      ...families.map(([label], i) => i + 1 + ". " + label),
      "",
      "## Interpretation",
      "",
      "The " +
        boardApps.length +
        " shared rows repeat the same board source. Do not sum them. Per-board configuration determines which controls render. CRM includes shared behavior, adapters and files without an application prefix. The raffle is outside the registry. The preserved Material Sourcing reference and identified probes are separated from application counts.",
      "",
      "This is a source review queue. A zero means no recognized marker in the indexed lines. JSX props on separate lines, dynamically constructed markup and external interfaces may be missed. Comments, helpers and acceptance code may match. The 01A scanner excludes generated bundles, vendor files and test directories. Confirm actual adoption, accessibility, presentation and submissions in browser workflows for each applicable route.",
    ].join("\n"),
  );
}
