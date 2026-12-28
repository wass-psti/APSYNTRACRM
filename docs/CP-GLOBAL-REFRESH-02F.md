# CP-GLOBAL-REFRESH-02F — Inventory and Project Leads

The existing shared signed reconciliation supplies the only automatic wake. Board
broadcasts do not imply native Inventory or Project Leads changes. No timer,
database function, permission, or mutation contract is introduced.

## Scope and request budget

- Inventory: refresh stock quantities for the currently visible loaded page,
  at most 50 item IDs, through the existing signed stock overview RPC. Keep the
  existing master-data snapshot and merge all five exact decimal quantities
  (including transfer-only inbound/outbound changes) by ID. Do
  not rebuild the full Inventory snapshot or run the foreground load.
- Project Leads: refresh the active registry or Clients page, at most 25
  records, with the same applied query, filters and cursor. Compare the entire
  ordered signed page before changing state. Refresh the current cursor window;
  do not silently rebase preceding pages. A changed next cursor is retained for
  the next explicit navigation.
- A quiet read does not rewrite navigation, reload the application, or submit
  an edit. Inactive views, focused input, dirty forms, open editors and stale
  scope responses are guarded. Genuine access failures clear inaccessible
  data according to the existing application behavior; eligible transient
  failures flow to shared retry/backoff.

These are incremental domain request limits, independent of the preexisting
shared workspace and role checks. Dashboard/master-data refresh, WorkTracer's
journal recovery, and Tool Traceability's full snapshot are deliberately not
added to this release.

## Acceptance

The shared bridge and app-specific repository tests cover exact scope, stale
responses, unchanged/equal data, one changed presentation, and error handling.
The existing Inventory and Project Leads workflows additionally run actual
native Chromium host fixtures at desktop and mobile sizes in light and dark
themes. Each layout must retain the visible page and input state over twenty
unchanged cycles without DOM mutations, apply the changed result, and honor
the bounded request budget. The signed API fixtures are disposable; production
certification requires unchanged CI coverage, all eleven hosted checks and
exact deployed asset verification. No production CPU percentage is inferred
from fixture timings.
