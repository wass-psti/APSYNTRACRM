# CP-FRT-REFERENCE-UI-01 — Fund Tracker reference interface

Fund Tracker follows the original Fund Release Tracker (Monday.com) recording
supplied on 2026-12-17. Frontend only: no migration, RPC, role or approval change.

## Where things live

- `frontend/apps/FundTracker/ui/reference-ui.css` — the whole skin (page, request
  form, Activity Log, Archive Storage), light and dark, scoped to Fund Tracker.
- `frontend/fund-tracker-fonts.css` — self-hosted Plus Jakarta Sans (SIL OFL 1.1).
- `frontend/apps/FundTracker/ui/components/` — SolidJS views. `FundTrackerCharts`
  and `FundTrackerFilters` are new.
- `frontend/frt-finance-ui.js` — native fallback with the same tracker layout.
  Controls marked `data-frt-local` (sorting, copy, CSV, filter toggle, company
  menu) are presentation-only and exist only in the SolidJS view.

## What the figures mean

- **Amount** is shown to finance roles and System Admin only. The signed register
  has no amount field, so it is read from the generated request name
  (`Category - COMPANY - 1,234.00`). Any other name shows `—`.
- **Requestor** stays `—`: the signed register does not return it.
- **Overdue** rows use the signed 72-hour bank-execution snapshots
  (`frt_bank_execution_snapshot`), read once per released request per session.
- **Budget utilization / Budget used** is liquidated ÷ requested, as in the
  original. No separate company budget is recorded.
- **Blocked** is counted from the loaded company requests (latest 100).

## Loading

The register paints as soon as the signed snapshot returns. Attachment counts,
deadlines and the archive badge follow in the background.

## Also fixed

Filtering by approval stage (for example Pending GM Approval) was dropped by the
route parser and reset to All statuses.

## Not connected

Bulk Import, Delete Request, On Behalf Of and department totals remain
unavailable until a backend contract exists.
