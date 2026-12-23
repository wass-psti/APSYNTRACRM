# CP-CRM-UI-COMPONENTS-01B · Application control inventory

Run `node scripts/cp-crm-ui-components-01b-coverage.mjs` at the repository root for the current matrix. Append `--csv` for the full owner, path, line, 01A markers and family IDs. The script reads tracked paths and current working files. Review unclassified lines marked `review` manually. Hidden submission values and input mode helpers are labeled separately.

4036 candidate lines in 311 source files, including 01A markers and supplemental element factories and property assignments in those same files. Sources are mapped across the CRM, 20 registered applications and the standalone raffle. Counts are matching lines per family. A single line may contain several controls or match multiple columns.

| Source | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Example |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CRM and shared files | 129 | 171 | 83 | 72 | 75 | 5 | 7 | 94 | 9 | 168 | 50 | 329 | [action-menu-experience.js L2](../frontend/action-menu-experience.js#L2) |
| FM1 Ticketing | 22 | 17 | 1 | 2 | 17 | 1 | 3 | 9 | 0 | 32 | 1 | 53 | [components.js L751](../frontend/fm1/components.js#L751) |
| TimeTracker | 48 | 53 | 15 | 7 | 41 | 31 | 8 | 29 | 0 | 157 | 3 | 170 | [ojt-identity-gate.js L68](../frontend/apps/TimeTracker/ojt-identity-gate.js#L68) |
| Fund Tracker | 36 | 22 | 4 | 10 | 16 | 6 | 3 | 3 | 2 | 45 | 7 | 68 | [FundTrackerDetailNavigation.tsx L21](../frontend/apps/FundTracker/ui/components/FundTrackerDetailNavigation.tsx#L21) |
| FuelTrack+ | 19 | 4 | 6 | 8 | 2 | 4 | 11 | 10 | 2 | 54 | 20 | 87 | [FuelTrackApp.tsx L22](../frontend/apps/FuelTrack/ui/FuelTrackApp.tsx#L22) |
| TradeLink | 22 | 25 | 3 | 5 | 19 | 5 | 10 | 3 | 1 | 48 | 9 | 66 | [TradeLinkApp.js L11](../frontend/apps/TradeLink/ui/TradeLinkApp.js#L11) |
| Paseo de Lomboy | 14 | 10 | 3 | 8 | 10 | 1 | 5 | 9 | 8 | 56 | 0 | 48 | [ManagedQrMethodCard.tsx L55](../frontend/apps/Paseo/source/src/admin/staging/ManagedQrMethodCard.tsx#L55) |
| TalkBox | 3 | 2 | 1 | 0 | 2 | 1 | 0 | 0 | 3 | 5 | 2 | 26 | [talkbox-native.js L172](../frontend/talkbox-native.js#L172) |
| Chatroom | 8 | 1 | 2 | 2 | 5 | 0 | 0 | 4 | 5 | 23 | 1 | 4 | [ChatroomApp.ts L341](../frontend/apps/Chatroom/ui/ChatroomApp.ts#L341) |
| FuelTrans Support Portal | 30 | 26 | 4 | 15 | 26 | 7 | 4 | 18 | 3 | 49 | 3 | 91 | [analytics-audit01.js L245](../frontend/fueltrans/analytics-audit01.js#L245) |
| Tool Traceability | 6 | 3 | 1 | 0 | 3 | 1 | 0 | 2 | 0 | 6 | 0 | 8 | [dashboard.js L72](../frontend/apps/ToolTraceability/dashboard.js#L72) |
| Toolbox Issues (shared) | 21 | 43 | 6 | 7 | 19 | 4 | 4 | 43 | 3 | 38 | 23 | 74 | [collaboration.js L49](../frontend/board/collaboration/collaboration.js#L49) |
| Order Intake | 13 | 14 | 1 | 0 | 10 | 2 | 3 | 7 | 0 | 22 | 1 | 18 | [OrderTable.js L8](../frontend/apps/OrderIntake/ui/components/OrderTable.js#L8) |
| Employee Evaluation | 16 | 13 | 3 | 0 | 13 | 2 | 0 | 15 | 5 | 2 | 0 | 4 | [employee-profile.js L3](../frontend/apps/EmployeeEvaluation/domain/employee-profile.js#L3) |
| Charter Navigator (shared) | 21 | 43 | 6 | 7 | 19 | 4 | 4 | 43 | 3 | 38 | 23 | 74 | [collaboration.js L49](../frontend/board/collaboration/collaboration.js#L49) |
| APS AIMS (shared) | 21 | 43 | 6 | 7 | 19 | 4 | 4 | 43 | 3 | 38 | 23 | 74 | [collaboration.js L49](../frontend/board/collaboration/collaboration.js#L49) |
| Material Sourcing | 30 | 28 | 5 | 0 | 21 | 8 | 12 | 11 | 3 | 48 | 9 | 62 | [batch-operations-ui.js L14](../frontend/apps/MaterialSourcing/batch-operations-ui.js#L14) |
| WorkTracer Portal | 10 | 9 | 2 | 2 | 6 | 3 | 0 | 11 | 0 | 8 | 0 | 29 | [activity-screen.js L9](../frontend/apps/DailyDepartmentActivity/activity-screen.js#L9) |
| IntraCom Portal | 11 | 5 | 0 | 0 | 5 | 20 | 0 | 5 | 1 | 23 | 0 | 7 | [portal.js L13](../frontend/apps/Intracom/portal.js#L13) |
| WASS/PSTI Inventory | 33 | 37 | 2 | 0 | 38 | 4 | 15 | 4 | 0 | 79 | 7 | 78 | [identifier-preview.tsx L24](../packages/wass-psti-inventory/components/identifier-preview.tsx#L24) |
| Project Leads Pre-Design Engineering | 70 | 31 | 8 | 1 | 31 | 12 | 5 | 31 | 5 | 102 | 7 | 160 | [AdditionalWorkspaces.js L5](../frontend/apps/ProjectLeads/AdditionalWorkspaces.js#L5) |
| Grand Raffle | 8 | 3 | 1 | 0 | 1 | 0 | 0 | 5 | 1 | 6 | 0 | 23 | [History.tsx L7](../frontend/apps/GrandRaffle/src/History.tsx#L7) |
| Fixtures and probes | 8 | 3 | 2 | 8 | 2 | 0 | 2 | 0 | 0 | 11 | 0 | 58 | [col-delete-b2-signed-fixture.js L186](../frontend/board/acceptance/col-delete-b2-signed-fixture.js#L186) |
| Reference copy | 15 | 9 | 1 | 3 | 7 | 1 | 1 | 6 | 0 | 16 | 1 | 78 | [App.tsx L3](../integrations/material-sourcing/src/App.tsx#L3) |

1. Text and text areas
2. Menus and selects
3. Search
4. Autocomplete and command palette
5. Single and multiple selection
6. Dates and calendars
7. Numbers, currency and percentages
8. Checkboxes, radios and toggles
9. Uploads and attachments
10. Validation and feedback
11. Filters, sorting and pagination
12. Other form actions and editors

## Interpretation

The 3 shared rows repeat the same board source. Do not sum them. Per-board configuration determines which controls render. CRM includes shared behavior, adapters and files without an application prefix. The raffle is outside the registry. The preserved Material Sourcing reference and identified probes are separated from application counts.

This is a source review queue. A zero means no recognized marker in the indexed lines. JSX props on separate lines, dynamically constructed markup and external interfaces may be missed. Comments, helpers and acceptance code may match. The 01A scanner excludes generated bundles, vendor files and test directories. Confirm actual adoption, accessibility, presentation and submissions in browser workflows for each applicable route.
