# Team Boards frontend reconciliation

The source ZIP is a working-tree snapshot, not a drop-in release. Preserve the
current mainline, including native applications, shared shell and signed access
contracts. Do not copy any dependency directories, database candidates or
browser artifacts from the archive into the frontend release.

## Qualified integration so far

- The original team stylesheet has one scoped geometry correction. Load it only for ordinary board
  item views, not on the Boards catalog, native apps or protected boards.
- The table exposes the team's group accents and selection-lane hooks while
  retaining the current row IDs, actions, selection and virtualizing renderer.
- The team title panel uses only board name and description already available
  in the signed view. It does not add presentation-only notification or favorite
  controls that would appear to persist when they do not.
- Synthetic Chromium checks: 1440, 949, 390 and 320px in light and dark themes.
  Horizontal table scrolling stays inside the group. The title pane opens with
  keyboard and dismisses with Escape. The team toolbar slots retain their existing filter controls, and opening a
  record emits the current detail action and its original ID. A same-data
  render of the original ZIP and draft grid matched row height (36px), all
  column widths, group accent, and horizontal scroll bounds in all eight
  width/theme combinations. The full interactive source is not yet certified. Leaving the route unloads the theme.

## Backend-dependent actions are not included in this slice

The ZIP contains local qualifying evidence for R143C and R143D1B and the newer
R143E4A restore reconciliation. The production migration ledger lists
`20261216010000 cp_wm_r143d1_group_recovery`; do not reapply it. Thirteen of the
fifteen archive-only client RPC names are present in the production catalog.
The Item ID read/configure functions are not present. Presence is not proof
of current runtime parity, and the staged SQL is not a setup instruction.

Before promotion, reconcile the archived header, group, toolbar, row and
recovery entry points individually. Keep unsupported Item ID controls out of
the candidate or resolve that contract in a separately approved change.
Exercise regular signed editor and viewer browser flows against a disposable
backend with matching contracts. For recovery, verify one mutation per
action, no reload or duplicate restore, exact row/group IDs, history and
search visibility, and byte-identical existing attachments. Keep native
application routes and permissions unchanged. Then run exact-head mainline
qualification and the Cloudflare asset/readback check.

## Group recovery draft

The ordinary board header links to a group-only Archive/Trash view. The
group editor offers recoverable Archive and Move to Trash instead of
permanent deletion. Archive/Trash validate the current board, revision
and authoritative item count before submitting once. Restore requires an
exact receipt, a fresh signed board snapshot, and a fresh history read
without the restored group before publishing success. Recheck reads only.
No new permission rules, item-ID RPCs, or database changes are part of this
draft. Synthetic service tests and Chromium checks do not replace disposable
PostgreSQL/Supabase and full signed-page acceptance.

## Signed disposable recovery gate

The board workflow also starts a blank loopback Supabase project with real
Auth, PostgreSQL, PostgREST and Storage. Its isolated SQL fixture uses the
archive's original group history/lifecycle functions and small fake board
tables/access and snapshot helpers. The test signs in separate owner and
viewer accounts, stores one synthetic private attachment, and uses the
candidate’s recovery dialog and client against the disposable functions.
It verifies both archive and trash cycles, a single restore per cycle,
read-only recheck, the same item and file IDs, and identical downloaded
bytes without browser navigation. It never points at the hosted project.
Passing this gate is not certification of the complete production schema,
global-search integration or a signed ordinary Board page in production.

## Ordinary-board query controls (next slice)

Search within the visible, already-loaded fields, including member display
names rather than raw identities. Hidden columns, file paths and non-rendered
data are not searchable. The field sort is stable and numeric for numbers,
with empty values at the end. Group by renders a temporary, read-only
projection of rows; it does not relocate records or change saved groups.
Controls reset when the signed board changes. No database procedures or
permissions are added by this slice.

## Full-page signed acceptance on the disposable stack

The browser signs in as both fixture roles using local GoTrue and opens the
actual ordinary Board route on desktop and mobile. Fixture PostgREST reads
validate page entry, group counts, search, temporary grouping, edit-control
visibility and owner-only Restore in the read-only recovery view. This uses
synthetic records and read-only fixture contracts, not production data or
production authorization changes. The signed workflow must pass before release.

The new query controls use native selects inside the Board toolbar disclosure.
This avoids nesting a second floating menu and leaves unrelated application
dropdowns unchanged.

Search retains its width on blur so clicking the neighboring Board controls
does not move the target between pointer-down and click.
