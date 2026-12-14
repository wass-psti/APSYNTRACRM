# CP-MS-UI-REDESIGN-02A | Register-first Material Sourcing

## Fresh assessment

On the signed 01A production release at 1,429 px, the header started at y=72, the action bar at y=233, and the seven-tile overview at y=287. The register heading started at y=686 and its filters at y=769. That was too much scrolling before daily register work. The register repeated counts and group headings; import/batch had little separation between setup, review, and commit; request views still competed with the register dashboard. 01A had already made columns and fields fit, but did not solve this hierarchy problem.

## Implementation

| Area | Changes |
| --- | --- |
| Workspace and navigation | Compact heading and grouped actions. Preserve the shared CRM sidebar, current paths, and in-app fallback on compact or collapsed sidebars. Request selection visibly leaves the register rather than keeping two active states. |
| Overview and register | Put the search and register first. The overview has a compact count summary and one keyboard-operable disclosure. Expanded overview keeps Local/Import shortcuts, the source chart, financial totals and FOREX references. Filters preserve open/closed state on the current view. |
| Table | One count status, one group heading, denser row spacing, legible labels and Lucide sort indicators, without changing column order, sorting, available fields or the existing horizontal scroller. Desktop pins the same two identity columns; mobile pins just the material name. |
| Forms and overlays | Section cards, clearer required-field and Main group cues, larger mobile inputs, consistent dialogs from review to commit, quieter detail drawer panels and icon-labeled Details/Tasks/Activity tabs. The process, restrictions, confirmation and recovery paths remain the same. |
| Requests and procurement | Keep their existing controls, routing and asynchronous requests, but organize the panel hierarchy and feedback. Suppress the register-only overview while My Requests/Queue is active. |

The existing React and TypeScript boundary, prefixed Tailwind/shadcn Button, and vendored Lucide provide both accessible controls and compatibility with the native fallback. The redesigned chrome uses the existing Material Sourcing colors and route-owned CSS. No new dependencies, global resets, database migrations, role grants, API calls or model training.

## Evidence and acceptance

- Build, lint, type check, static source graph, and repository suite run against the latest candidate. The hosted release must match the exact public main build.
- Native Chromium verifies lost-receipt recovery, archive/restore, bulk and batch, quotes, signed price readbacks, filtering and sorting. A focused acceptance check requires the register to save at least 140 px above the filters when the dashboard is collapsed; keyboard activation and filter rerender must preserve access to the overview.
- Built-package React/native parity covers 1440, 1024, 834 and 390 px in both themes. Add Material separately covers 1440, 834, 390 and 320 px in both themes and verifies editable Requestor fields without protected financial fields. The primary submit action must pass 4.5:1 text contrast. A supplementary axe scan checks the register and Requestor form at four widths in both themes.
- After deployment, verify the signed register, overview, requests, drawer and Add Material. Use a read-only production check and synthetic role fixtures for writes. Record any account or device limitations rather than signing off untested flows.
