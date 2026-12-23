# CP-BOARD-UPDATES-04B — Item workspace and interaction parity

The message icon still opens the signed React Updates drawer. This milestone
adds resizable desktop workspace, compact composer activation on click, a
consistent card/reply layout, and Files and Activity Log views. Item details
remain available. Small screens use full-width workspace and touch targets.

Files/Activity use the existing authenticated `wm_get_board_item_workspace`
read on demand; no extra per-row or startup request, no new database migration,
role, table, permission grant, or write. The existing signed paginated update
service remains authoritative for Updates. The legacy workspace read also
returns update bodies; those are intentionally ignored. The tabs share a
single snapshot while open. An explicit download rechecks the registration
and signed Board access; when the signed update attachment is already loaded,
the existing SHA-256-verifying download is used. Legacy item workspace files
without a checksum in the prior read contract use the private Storage path
and exact registered length. The user-facing UI does not claim a hash where
none is returned by that contract.

This milestone does not implement scheduled posts, reminders, an account-wide
feed, reply attachments, team mentions, AI, or additional rich document types.
These remain distinct functionality rather than decorative controls.

Acceptance: 8 desktop/tablet/mobile light/dark fixture layouts, signed
owner/viewer item-file and activity reads, byte-exact disposable downloads,
retained update draft, unchanged management write counts, and preserved M1–M4
regression tests. No live production test records.
