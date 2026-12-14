# User Manual Documentation Maintenance Ledger

**Ledger ID:** CP-PLATFORM-USER-MANUAL-01A  
**Last source reconciliation:** 2026-12-14  
**Repository:** `wass-psti/APSYNTRACRM` (public; default branch `main`)  
**Candidate PR:** [#1534](https://github.com/wass-psti/APSYNTRACRM/pull/1534)  
**Reconciled main baseline:** `232caa480ea98a5086bd172aec8ec2932e8e51df` (includes PR #1536 Material Sourcing UI Redesign)  
**Candidate status:** source-reviewed; production deployment and signed hosted acceptance pending.

## 1. Initial maintenance record

| Record | Date | Evidence | Result |
|---|---|---|---|
| Mainline reconciliation | 2026-12-14 | PR #1536 Material Sourcing UI Redesign, `frontend/apps/MaterialSourcing/native-screen.js`, `presentation.js`, `material-sourcing-add-material.js` | Material Sourcing navigation, Requestor Add Material form and Warehouse Release Queue were rechecked; guide wording matches the current mainline UI. |
| Registry reconciliation | 2026-12-14 | `frontend/workspace-application-ownership.js`, `workspace-application-routing.js`, `shell-navigation.js` | 20 registered application records; 18 visible Work Management applications; Toolbox is an internal TalkBox dependency; Project Leads is registered but not in the observed navigation. |
| Central entry point | 2026-12-14 | `frontend/user-manual-tools.js`, `frontend/apps/CrmShell/ui/UserManual.tsx` | Shared entry is injected into the current CRM shell and derives application choices from the current workspace navigation. |
| Search and guide catalog | 2026-12-14 | `frontend/apps/CrmShell/ui/manual-catalog.ts` | Cross-application search, app filtering, prerequisites, ordered instructions, outcomes, troubleshooting and evidence references. |
| Existing manual links | 2026-12-14 | TradeLink, Fund Tracker and Employee Evaluation routes | Existing manuals remain authoritative and are opened through their existing routes. |
| Visual/browser qualification | 2026-12-14 | `scripts/cp-platform-user-manual-01a-browser.mjs`, CI artifact | Synthetic light desktop and dark mobile screenshots; eight responsive theme/viewport presentations; guided steps, search, contextual scope, existing manual links, focus and workspace-change behavior. |
| Production reconciliation | Pending | Main SHA and Cloudflare Worker asset manifest | Record only after the PR is merged and the production Worker is verified against the exact main revision. |
| Signed hosted acceptance | Pending | Signed-in production browser acceptance | Record the authenticated session's actual visible application scope, manual entry, search, guide, links, theme and responsive results. Do not fabricate a user signature. |

## 2. Application documentation maintenance state

| Application | Current manual coverage | Maintenance rule |
|---|---|---|
| FM1 Ticketing | Navigation and source-contract status only; operational acceptance is still pending. | Do not add ticket procedures until the current production contract and workflow acceptance are verified. |
| TimeTracker | Clock session, leave, manual attendance and overtime. | Recheck GPS, attendance, leave and OT policy instructions whenever their route, UI or service contract changes. |
| Fund Tracker | Request search and existing User Manual. | Keep the existing financial manual authoritative; update the search guide when request filters or navigation change. |
| FuelTrack+ | Request submission, approvals, LightFuels and Activity. | Recheck request, approval and refueling stages when the signed native service or receipt workflow changes. |
| TradeLink | Existing User Manual and manual entry. | Preserve the existing manual and update its entry link if the route changes. |
| Paseo de Lomboy | Court booking selection and payment setup conditions. | Recheck booking and payment instructions against the current guest submission service; never imply a reservation or payment when no receipt exists. |
| TalkBox | Issue workspace and meeting operations. | Recheck the Toolbox-backed issue workflow and meeting records when their native repository changes. |
| Chatroom | Direct conversations, groups and media. | Add Stories procedures only after the current story workflow is source-reviewed and accepted. |
| FuelTrans Support Portal | Ticket creation, queue, analytics/audit, Shift Handover and Station Manager. | Recheck shift coverage, ticket validation, station registry availability and personnel selection before updating instructions. |
| Tool Traceability | Borrow request, request lifecycle, inspection, catalog and history. | Keep physical return and inspection release as separate documented steps. |
| Order Intake | Search, native PO creation, financial preview, status workflow and archive/restore. | Recheck required fields, supported currencies, financial readback and historical-record behavior after editor or lifecycle changes. |
| Employee Evaluation | Existing nine-section manual and manual entry. | Keep the existing approved criteria and evaluation period guidance authoritative. |
| Charter Navigator | Shared board navigation only. | Do not invent board-specific columns or procedures without a current board contract. |
| APS AIMS | Shared board navigation only. | Do not invent board-specific columns or procedures without a current board contract. |
| Material Sourcing | Register search/export, procurement context, requests and Release Queue, bulk import, batch operations and Requestor register creation. | Recheck signed capabilities and ordinary-field boundaries whenever the Material Request Hub contract changes. |
| WorkTracer Portal | Tasks, Team Insights and Employee Setup. | Recheck task reporting, employee setup and the distinction between reporting and Teams organizational assignments. |
| IntraCom Portal | Discussion feed, notifications, Department Workspaces, Daily Toolbox and Management Reports. | Recheck saved/live briefing state, report exclusions and native thread actions after service changes. |
| WASS/PSTI Inventory | Item search, stock movements/counts, transfers/requisitions, purchasing and reports. | Recheck native service availability, physical-count semantics, document states and report definitions; never document financial valuation as implemented. |

## 3. Update triggers

A guide must be reviewed in the same change set when any of the following changes:
- Application ownership, visibility, route or sidebar label.
- A module, screen, action, field, filter, workflow state or validation rule.
- A signed capability or backend service contract used by the documented procedure.
- A database migration that changes the record shape, status lifecycle or reporting definition.
- An existing application manual or deep link.
- The supported responsive layout, theme or shell integration.

## 4. Maintenance procedure

1. Identify the exact application and affected article IDs.
2. Inspect the current UI, route, source components, existing manual and tests.
3. Confirm whether the feature is implemented and available in the current application contract.
4. Update the guide, evidence reference, coverage ledger and this maintenance record in the same PR.
5. Add a focused catalog search test and browser acceptance when the workflow or navigation changes.
6. Run the full frontend and relevant application regression workflows.
7. After merge, reconcile the exact main revision with the Cloudflare Worker.
8. Record hosted acceptance only for behavior actually exercised in the signed-in production session.

## 5. Acceptance status vocabulary

- **Navigation only:** current application navigation is documented; detailed procedures are not certified.
- **Source reviewed:** the guide matches current source and existing manuals; production workflow acceptance is pending.
- **Workflow accepted:** the procedure passed a recorded synthetic or approved production workflow test.
- **Production reconciled:** exact main SHA and deployed Worker assets match.
- **Signed hosted accepted:** the current production UI and workflow were verified in the authenticated session and the acceptance record is complete.

Never upgrade a guide's status solely because a source file exists or a navigation entry is visible.
