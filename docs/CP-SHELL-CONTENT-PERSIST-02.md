# CP-SHELL-CONTENT-PERSIST-02 — Persistent invited Boards in the sidebar

## Verified source findings

The current content tree is already stored once per workspace by the existing
signed read/set/placement RPCs. A read-only production integrity check confirmed
that the saved tree was valid and its nested Board references resolved to active
Boards; no production data needed repair. Existing Board catalog and access
contracts independently determine visible Board links.

Three client defects explained the inconsistent arrangement: the read-only
content-tree RPC was uncategorized and evicted concurrent Board/context reads;
the tree was fetched only by explicit workspace hydration, so other members
could retain old placement; and transient tree read errors replaced a verified
arrangement with an empty array. A deep Fund Tracker entry also intentionally
deferred the Board catalog and did not hydrate it until navigation away.

## Changes and invariants

- Treat `apsyntra_content_tree_read` as a signed stable read, not a mutation.
- Use the existing platform reconciliation cadence (at most one additional tree
  read per 60 seconds per signed scope, no new timer, no per-row requests).
  Ignore unrelated Board broadcasts. An active sidebar menu/rename/drag defers
  application of new presentation; genuine signed denial is not deferred.
- Keep the last successful arrangement on a transient failure only in the
  same actor/workspace/token scope. Reject late responses after account,
  workspace or local write changes. An unchanged result does not patch DOM.
- Persist only through existing server-authorized arrangement and placement
  contracts; locally serialize both. Menu operations use the current model.
  A queued edit with a changed baseline replays the current menu operation
  once when a safe redo callback exists, otherwise it is rejected. Undo is
  offered only for an exact saved arrangement and cannot overwrite an
  intervening change or cross workspace/account scopes. Spreadsheet-created Board placement invalidates any
  pre-commit read before its existing workspace refresh.
- The native-app route catalog is hydrated only during the existing periodic
  reconciliation or an explicit manual refresh for routes that otherwise skip
  generic catalog reads. Initial renders and socket joins do not read the
  Board catalog, preserving the native cold-entry contract. Ordinary routes reuse their existing catalog.
  New invites or arrangement changes are visible on the next eligible signed
  reconciliation or explicit refresh, not claimed instantaneous across devices.
- Continue intersecting saved references with the independently signed Board
  catalog; empty inaccessible folders are not rendered for ordinary members.
  Folder expand/collapse remains per-person/per-workspace in the browser.
  Preserve sidebar scroll and focused entry on a changed projection.
- No new database migration, permission, access rule, table, timer or dependency.

## Acceptance

Focused Node regression suite: 77/77 passed, including actual DomainApi
concurrent Board hydration, signed scope races, real denial, unchanged
presentation, native catalog read bound and spreadsheet placement read invalidation.

Disposable PostgreSQL 17.5 (PGlite) ran the actual unchanged app-order and
content-tree migration source with matching production Board access predicate
and simulated signed claims. A two-folder placement persists at the same
revision, repeated placement is idempotent, invited viewer accesses only the
invited Board, uninvited/foreign/anonymous actors cannot open it, non-admin
arrangement writes are denied, and later invite/revoke changes only catalog
membership. Marker: `CP_SHELL_CONTENT_PERSIST_SIGNED_CLAIMS_PASS`.
This is disposable SQL signed-claims acceptance, not a genuine hosted
GoTrue session. The same fixture runs in existing CI on a separate empty DB
inside the loopback-only disposable stack.

Actual Chromium sidebar-controller fixture (mocked signed responses, not live
authentication): desktop 1440 light and mobile 390 dark both passed the
existing menu's Move to action, nested reload, invited-viewer expansion,
uninvited exclusion, revoked visibility, and transient read preservation.
Each layout exercised 20 unchanged cycles with zero sidebar patches and one
administrator placement write; no background writes. Marker:
`CP_SHELL_CONTENT_PERSIST_BROWSER_PASS`.

Required release gates: run the full combined CI, retain existing signed
Board and application checks, and verify 11/11 hosted checks and exact live
assets after merge. No production migration activation required for this
sidebar-only fix. Do not create production test Boards or modify memberships
without explicit operational authorization.
