# CP-GLOBAL-REFRESH-02C — TradeLink quiet register reconciliation

## Demonstrated problem
The global scheduler reused the foreground All Documents loader. Every
background refresh reset the cursor to page one, cleared selection, removed
the preview during the read and reopened the latest revision. A status
message inserted ahead of the document list also changed React path keys,
remounting the register and preview despite the same route.

## Implementation
Reuse the existing signed search and revision APIs, not a new backend.
Read the current applied cursor and filters, preserve the unapplied filter
input and cross-page selection, and prepare the next view atomically.
Maintain the selected historical revision; a latest-revision preview follows
the same document's signed latest revision. If a preview lies outside the
page, at most one bounded visibility lookup is performed. A partial lookup
cannot prove absence. A denied signed read clears the unavailable records.
Transient failures retain the prior view and use shared scheduler recovery.
Reject responses that cross user, workspace, route, role, selection, editor,
or preview changes. Pause when a document action menu is open.

Keep TradeLink's React list and preview boundaries keyed by their semantic
identity. Reuse the existing DOM and restore scroll/focus on changed content.
Do not alter draft saves, approval rules, permissions, production records,
or the 30s/90s/270s shared refresh bounds.

## Acceptance
- An unchanged register requires exactly one signed page read and no preview
  read if closed. No loading/busy presentation or state replacement.
- Open preview: reuse its signed row when present; verify revision, history,
  and attachments without resetting the visible page or selected revision.
- Four Chromium desktop/mobile light/dark layouts: 20 unchanged and one changed
  cycle each; page, applied/unapplied filters, selection, preview revision,
  scroll, focus, expanded filters, and React DOM identity are retained.
- Preserve ordinary foreground editor and register behavior, denial handling,
  all existing regression tests and serialized 11-check release.
