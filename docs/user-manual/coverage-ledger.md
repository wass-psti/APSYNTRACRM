# User Manual Application Coverage Ledger

**Assessment date:** 2026-12-14  
**Live UI observation:** Work Management workspace, signed-in CRM browser, current Material Sourcing route.  
**Repository baseline for application ownership:** `main` revision `232caa480ea98a5086bd172aec8ec2932e8e51df` (includes PR #1536 Material Sourcing UI Redesign).  
**Scope:** current workspace navigation plus every registered application and its exposure state.

## 1. Registry reconciliation

The current ownership manifest contains:
- 12 board-backed modules.
- 8 auxiliary registrations: six fixed auxiliary applications plus WorkTracer Portal (DDA) and Project Leads.
- **20 registered application records** in the current configuration.

The signed-in Work Management navigation snapshot showed **18 visible user-facing applications**. Two registered records are not separate entries in that navigation:
1. `toolbox` / Toolbox Issues is retained as an internal board dependency for TalkBox; the route resolver deliberately suppresses its standalone navigation entry.
2. `project-leads` is registered and enabled in source, but was not present in the current signed-in navigation projection. The manual must not expose it to users until the existing navigation does.

This supersedes the older 18-entry snapshot in `docs/CP-CRM-FE-MOD-01A-APPLICATION-INVENTORY.md`, which predates the current Chatroom and Project Leads registration state. No registry, access policy or workspace setting is changed by this documentation work.

## 2. Visible application coverage

| Application ID | Current navigation label | Source-backed modules / navigation | Manual coverage |
|---|---|---|---|
| `fm1-ticketing` | FM1 Ticketing | Overview, Tickets, Duty, Approvals, Assets & I/O, Preventive, Engineering, Commercial, Reports, Notifications, Administration | Navigation only. Contract source still reports `AWAITING_ACCEPTANCE`; no production workflow certification. |
| `timetracker` | TimeTracker | Overview, Clock, Employees, Log, OT, Leave Manager, Reports, Calendar, My Hours, Team, Monitor, GPS | Clock session, leave request, manual attendance and manual OT guides; section navigation. |
| `frt` | Fund Tracker | Tracker, Executive Dashboard, OPEX Analytics, User Manual | Request search/filter guide; existing financial manual retained. |
| `fueltrack` | FuelTrack+ | Dashboard, Analytics, All Requests, New Fuel Request, Approvals, LightFuels, Activity | Request composer, approvals, LightFuels processing and Activity Center guides; signed-service unavailable state documented. |
| `tradelink` | TradeLink | Create New, All Documents, Activity, Analytics, User Manual | Existing seven-topic TradeLink manual linked and retained. |
| `paseo-de-lomboy` | Paseo de Lomboy | Courts, court details, booking, customer details, review, payment/QR payment, reservation status and receipt; admin routes are separately registered | Booking-selection guide documents the current payment setup/QR service conditions; it does not claim sample selections are reservations. |
| `talkbox` | TalkBox | Issue overview, search/status filters, issue detail, assignment, time tracking, updates, attachments, subtasks, meeting sheets and meeting history | Issue lifecycle and meeting sheet guides. Hidden Toolbox board remains an internal dependency, not a separate app. |
| `chatroom` | Chatroom | Chats, Contacts, Stories; All, Unread, @ Mentions and Groups filters; direct/group messaging, mentions and media | Direct conversation and group/media guides. Stories navigation is identified but no unverified story workflow is claimed. |
| `fueltrans` | FuelTrans Support Portal | Create Ticket (three-stage form), Ticket Queue, My Claimed Tickets, Shift Handover, Station Manager, Analytics & Audit, Notifications, Administration | Ticket creation, queue filters, analytics/audit, Shift Handover and Station Manager guides. Native rich-text formatting and authoritative personnel selection remain incomplete; hosted workflow acceptance pending. |
| `tools` | Tool Traceability | Personnel, Catalog, New Request, Inspection Queue, My Requests and Traceability Log; request states Pending Approval, Borrowed, Returned and Rejected | Borrow-request, request lifecycle/inspection, catalog search and traceability history guides. |
| `orders` | Order Intake | Dashboard, Workflow, Search, All Orders, Archived; native New PO editor, live financial preview, status transitions, archive/restore, order activity and confirmation | Search/filter, native PO creation/readback and workflow/archive guides. Historical source records are documented as read-only. |
| `evaluation` | Employee Evaluation | Employee Directory, Configuration, HR Analytics, GM and Supervisor views; existing nine-section manual | Manual open/download guide; current approved criteria and period conditions retained. |
| `charter` | Charter Navigator | Board-backed shared CRM runtime | Navigation only; board-specific columns are not inferred. |
| `aims` | APS AIMS | Board-backed shared CRM runtime | Navigation only; board-specific columns are not inferred. |
| `materials` | Material Sourcing | All items, Add Material, Bulk Import, Batch operations, My Requests, Request Queue/Release Queue, Supplier & PO references, Key metrics and procurement workflow | Search/filter, public-field export, procurement context, request lifecycle, bulk import, batch operations and signed Requestor register creation using ordinary fields only. Requestor creation is separate from Admin commercial fields and bulk/batch capabilities. |
| `daily-department-activity` | WorkTracer Portal | Tasks, Team Insights, Employee Setup; task filters, date, grouping, reporting and organizational setup | Task search/filter/create, Team Insights and Employee Setup guides. Reporting assignments are distinguished from Teams and historical activity sources. |
| `intracom` | IntraCom Portal | Discussion Feed, Notification Inbox, Daily Toolbox, Department Workspaces, New Thread, Management Reports | Discussion search/reply, notification inbox, department workspace, Daily Toolbox and Management Reports guides. HR/reporting limitations and saved-vs-live briefing states are explicit. |
| `inventory` | WASS/PSTI Inventory | Dashboard, Inventory, Locations, Reference directories, Stock Movements, Transfers, Requisitions, Purchasing, Reports | Item search, stock movements/counts, transfers/requisitions, purchasing and read-only reports guides. Financial valuation is not implemented; unavailable native services are not represented as completed workflows. |

## 3. Registered but not separately exposed

| Application ID | Registered purpose | Exposure decision |
|---|---|---|
| `toolbox` | Existing board module used by TalkBox | Internal dependency; no separate user-facing manual entry. |
| `project-leads` | Project Leads Pre-Design Engineering | Registered and enabled, but absent from the observed signed-in navigation. A starter article exists in the catalog but is filtered out until the current navigation exposes the application. |

## 4. Application-specific source references

- **Ownership and visibility:** `frontend/workspace-application-ownership.js`, `frontend/workspace-application-routing.js`, `frontend/shell-navigation.js`.
- **FM1:** `frontend/fm1/constants.js`, `frontend/fm1/index.js`, `docs/CP-FM1-CORE-04.md`.
- **TimeTracker:** `frontend/apps/TimeTracker/time-tracker-section-navigation.js`, `TimeTrackerClockScreen.js`, `time-tracker-leave.js`, `docs/CP-TT-MANUAL-ATTENDANCE-01.md`, `docs/CP-TT-MANUAL-OT-01.md`.
- **Fund Tracker:** `frontend/apps/FundTracker/fund-tracker-application.js`, `docs/CP-FT-NAV-01A-ROUTE-AWARE-NAVIGATION.md`.
- **FuelTrack+:** `frontend/apps/FuelTrack/fueltrack-v3-application-route.js`, `frontend/apps/FuelTrack/ui/components/FuelTrackNewRequest.tsx`, `FuelTrackApprovals.tsx`, `FuelTrackRequests.tsx`, `FuelTrackLightFuels.tsx`, `FuelTrackActivity.tsx`.
- **TradeLink:** `frontend/apps/TradeLink/tradelink-application-route.js`, `docs/CP-TL-USER-MANUAL-UI-01.md`.
- **Paseo:** `frontend/apps/Paseo/source/src/app/router.tsx`, booking, review, payment and QR payment pages.
- **TalkBox:** `frontend/talkbox-application.js`, `frontend/talkbox-ui.js`, `frontend/talkbox-native.js`, `frontend/workspace-application-ownership.js`.
- **Chatroom:** `frontend/apps/Chatroom/ui/ChatroomApp.ts`, `messaging-service.ts`, `media-ui.ts`, `media-service.ts`.
- **FuelTrans:** `frontend/fueltrans/app.js`, `create-ticket-view.js`, `ticket-create16.js`, `ticket-domain.js`, `queue-filters15.js`, `queue-view26.js`, `analytics-audit01.js`.
- **Tool Traceability:** `frontend/apps/ToolTraceability/dashboard.js`, `management.js`, `model.js`, `repository.js`.
- **Order Intake:** `frontend/order-intake-route.js`, `frontend/order-intake-application.js`, `frontend/order-intake-ui.js`, `frontend/order-intake-editor.js`, `frontend/order-intake-lifecycle.js`, `frontend/order-intake-native.js`.
- **Employee Evaluation:** `frontend/employee-evaluation-route.js`, `frontend/apps/EmployeeEvaluation/pages/manual.js`.
- **Charter Navigator / APS AIMS:** `frontend/board/services/manifest.js`, `frontend/workspace-application-ownership.js`.
- **Material Sourcing:** `frontend/apps/MaterialSourcing/native-screen.js`, `native-entry.js`, `presentation.js`, `feature-capabilities.js`, `registry-model.js`, `request-lifecycle-ui.js`, `bulk-import-ui.js`, `batch-operations-ui.js`, `frontend/material-sourcing-add-material.js`, `frontend/material-sourcing-atomic-create.js`, `docs/CP-MS-REGISTER-REQUESTOR-CREATE.md`.
- **WorkTracer:** `frontend/worktracer-route.js`, `frontend/apps/DailyDepartmentActivity/activity-screen.js`, `activity-controller.js` (Tasks, Team Insights and Employee Setup).
- **IntraCom:** `frontend/intracom-route.js`, `frontend/apps/Intracom/ui/NativePortal.js`, `notifications.js` (Discussion Feed, Department Workspaces, Daily Toolbox, Notification Inbox and Management Reports).
- **Inventory:** `frontend/inventory-route.js`, `packages/wass-psti-inventory/components/native-inventory-app.tsx`, `native-inventory-operations.tsx`, `native-purchasing.tsx`, `native-reports.tsx`, `lib/inventory-reports.ts`.

## 5. Acceptance status

- The 18 visible applications receive a dynamic navigation starter article from the existing sidebar projection.
- Source-backed detailed articles are available for the workflows listed above.
- Existing Fund Tracker, TradeLink and Employee Evaluation manuals are retained.
- The Requestor register-creation migration `20261214042825_cp_ms_register_requestor_create` is recorded in production Supabase. The corresponding Material Request Hub atomic creation, sourcing security, mainline role and disposable lifecycle acceptance workflows passed on main revision `173f627cce141ea2b141fa01468358ae31465ebc`. The manual article documents the signed capability and ordinary-field boundary; dedicated signed browser acceptance through the live Requestor account remains pending.
- The manual catalog unit tests and synthetic browser acceptance are required in the main frontend workflow.
- Synthetic screenshot artifacts are retained by CI; production screenshots containing live data are not committed.
- **Not yet certified:** full feature-by-feature procedure coverage for all 18 visible applications; FM1 operational acceptance; FuelTrans full end-user workflow acceptance; every role-specific application variant; and signed hosted production acceptance after main merge and Worker deployment.

## 6. Ongoing coverage rule

A navigation entry is not evidence that every feature is implemented. A source file is not evidence of production acceptance. Keep each article at the narrowest status supported by its evidence. Hidden, disabled, placeholder, unavailable or unactivated features must remain explicitly marked as such.
