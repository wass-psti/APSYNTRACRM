# CP-FT-NAV-01A — Route-Aware Fund Tracker Navigation

## Scope

Refine the existing CRM-native Fund Tracker. This change does not create or rebuild the application, replace its router, change financial calculations, introduce backend operations, or alter role assignments.

## Existing implementation reused

- Native Fund Tracker application route and canonical Fund Released Tracker board.
- Existing signed FRT snapshot, request-detail, audit, discussion, voucher, liquidation, archive, notification and intercompany operations.
- Existing CRM hash router and browser history.
- Existing CRM global command palette (Cmd/Ctrl + K).
- Existing four Fund Tracker views: Tracker, Executive Dashboard, OPEX Analytics and User Manual.

## Navigation route contract

The existing #/fund-tracker route now carries bookmarkable view and register context:

| Parameter | Values | Purpose |
| --- | --- | --- |
| view | tracker, executive, opex, manual | Selected application section |
| company | Existing company code | Selected FRT company |
| status | all, pending, in_progress, completed, or a source status | Register status filter |
| filing | all, FILED, NOT_FILED | Filing status filter |
| search | Up to 120 characters | Existing signed request search |
| from, to | ISO date | Client-side date-needed range |
| page | Non-negative integer | 25-row page in the current safe list projection |
| action | Existing request, archive, activity, notification or refresh action | One-shot command-palette navigation |
| section | intercompany | Scroll to the existing Intercompany Ledger |

Existing #/fund-tracker/record/{companyCode}/{requestId} links remain supported. Existing q query parameters used by global native search remain accepted.

The parser validates route values, and the company remains subject to the existing signed FRT company snapshot. The route is navigation state, not an authorization source.

## Implemented

1. View, company, filter and page state is serialized into the existing hash route.
2. Company and view changes create browser-history entries; back, forward and refresh resolve through the existing router.
3. Same-board FRT navigation reuses the already loaded native board shell and refreshes only the existing signed financial snapshot.
4. Request detail opens a deep link containing the originating company and list context; close/back returns to that context and restores the previous list scroll position.
5. The existing global command palette receives FRT commands for the four views, new request, archive, activity, notifications, Intercompany Ledger, refresh and pending-status filtering.
6. Company switch commands are included only when the existing FRT snapshot matches the current signed user and workspace.
7. The register exposes the existing safe search, status and filing filters, date-needed filters, KPI status drilldowns and client-side pagination over the currently returned safe request projection.
8. Request details provide direct access to existing comments, Activity Log, voucher and liquidation interfaces.
9. OPEX exposes a direct shortcut to the existing Intercompany Ledger, including its existing unavailable-state panel.
10. Mobile request details use a full-screen reading surface; the request table and application navigation remain horizontally accessible.
11. Unified-register attachment actions resolve the originating company for each request. Attachment counts, upload, view and download-all reuse the existing signed FRT RPCs and private `frt-attachments` bucket; a metadata outage in one company does not disable the other companies.

## Explicitly deferred

The following reference-only features remain deferred because the current signed FRT contracts do not expose the required data or operations. This release adds no placeholder controls or backend operations for them:

- **Register and workflow:** Bulk Import; role-perspective and requestor filters; sortable columns; row checkboxes and bulk-action bar; progressive server-side “Load More 50”; attachment preview; Repeat Request; full request editing; request deletion; permanent archive deletion; batch approval, archive or liquidation; and overdue-liquidation KPI drilldown.
- **Shell and notifications:** system-health/payee-storage status indicator; bulk mark-all-read and clear-all notification actions; mobile card-based request-list conversion; and secondary-toolbar collapse into a More menu.
- **OPEX analytics:** date presets and OPEX-specific date-range queries; auto-refresh; saved views; general financial and OPEX CSV/Excel/PDF exports; anomaly and budget-variance alerts; category transaction drilldown; department allocation; company-wide expenditure distribution; and bulk liquidation reminders.

The existing signed Activity Log, notification read view, archive listing/restore, company profile editor, comments/discussion, voucher and liquidation interfaces remain existing application operations. Their behavior is not replaced or expanded by this navigation change.

The current safe list contract returns a bounded projection. Pagination is client-side in 25-row pages over that returned projection; this change does not claim to add server-side pagination or retrieve records outside the existing response.

Aggregate-only OPEX values remain informational when the current data contract cannot identify the underlying records. They are not given fabricated drilldown destinations.

## Preserved

- Existing FRT database and RPC contracts.
- Existing financial and approval calculations.
- Existing workflow operations and server-side checks.
- Existing role definitions and assignments.
- Existing company and workspace model.
- Existing CRM router, command palette and theme system.
- No database migrations or new dependencies.
- Repository visibility remains public.

## Verification

- Unit tests cover route round-trips, invalid route values, record deep links, safe filters, pagination, KPI drilldowns, command registration and responsive CSS delivery.
- The existing Fund Tracker Chromium acceptance script covers rendered controls, filter submission, responsive details and OPEX ledger navigation.
- Full CI and production authenticated navigation acceptance are recorded separately from implementation; a successful synthetic browser test is not evidence of a production session.
