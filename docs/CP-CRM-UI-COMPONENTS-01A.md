# CP-CRM-UI-COMPONENTS-01A · Shared controls

Base ffff8f8044c34d1718fd3b2cf3650ad2d3935361. Retain native field names, constraints, values, event ownership, file inputs and form submission. No new dependencies. Existing DOM adapters, the pinned positioning fallback, source-owned shadcn patterns, prefixed Tailwind and Lucide cover these needs. A second combobox library would add competing keyboard and focus handling.

## Inventory and boundaries

Run node scripts/cp-crm-ui-components-01a-inventory.mjs > controls.csv from a Git checkout. The script lists candidate source lines and emits registry and coverage counts to stderr. The extended scan covers 787 tracked source files and flags 3,520 candidate lines in 310 files. It includes the Inventory package and preserved Material Sourcing reference source. The latter is not a second production application. Patterns include JSX, HTML templates, element factories, role attributes and interaction markers. Categories overlap. Generated artifacts, test fixtures, mocks and vendors are excluded. Computed tags and runtime-only controls require manual confirmation. Counts are not a census of mounted controls.

| Surface | Shared implementation |
| --- | --- |
| CRM, boards, settings, access, dialogs, directory | Document-level form, dropdown and search adapters plus workspace tokens |
| Toolbox Issues, Charter Navigator, APS AIMS | Board controls and native inline editor exceptions |
| FM1, TimeTracker, Fund Tracker, TradeLink, TalkBox, Chatroom | In-document controls with source-owned editors, calendars and commands retained |
| Tool Traceability, Order Intake, Employee Evaluation, Material Sourcing | Shared field, menu, numeric, file and selection styling in the CRM document |
| FuelTrans and WASS/PSTI Inventory | Shadow-root field rules inherit workspace tokens with standalone fallbacks, focus and error states, responsive sizing and native picker behavior |
| WorkTracer, IntraCom, Project Leads | Shared layer in the host document, including dynamic routes |
| FuelTrack+ | Typed inputs for request creation, approvals, filters, activity and refueling |
| Paseo de Lomboy | Native administration plus typed fields in separate public booking and management bundles |
| Grand Raffle | Separate participant search, filter, roster, upload and prize controls |
| Global search | Shared typed input preserves the command palette ref, active descendant and result ownership |

Shared layer availability does not certify each route. App-specific styles, shadow roots, custom calendars, pagers, sort controls, third-party content and signed submissions need workflow checks. Preserve explicit opt-outs. Native multiple, listbox and over-400 option selects remain native. For 10–400 choices the enhanced popover filters locally by group and name, supports accent-insensitive terms and keeps disabled choices unavailable. A failed positioning dependency leaves native selects usable.

## Verification

Use the lockfiles in the root, frontend/apps/Paseo/source and frontend/apps/GrandRaffle. Build the two standalone applications with npm run build:pdl and npm run build --prefix frontend/apps/GrandRaffle. Include their versioned assets in the Git index before production packaging. Use npm run build:cloudflare:production then npm test.

Set CHROME_BIN to a Chromium executable and run node scripts/cp-crm-ui-components-01a-browser.mjs. Use --hosted after release for the same synthetic form against the production modules. This isolates the form and never submits to a production endpoint. It exercises the native Popover placement path. Also run the independent dropdown, global search, Paseo and application browser suites.

Use --benchmark with COMPONENTS_BASE set to a checkout of the base revision, then repeat without the variable. The fixture swaps only the select module and stylesheet. For 400 options and 100 synchronous selection changes per sample, the median of 21 samples after two warmups was 8.0 to 0.4 ms in light mode and 7.9 to 0.4 ms in dark mode. Fifty arrow moves changed aria-selected 20,000 times before and 100 times after. These are local component operations excluding paint, auth and network. The main stylesheet grew 6,993 bytes. No end-to-end timing claim.
