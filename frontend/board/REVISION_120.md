# Revision 120 — Column header Group by within existing tables

Apply over Revision 119. This is a frontend-only change; no SQL or dependencies are included.

- Column header three-dot menu → Group by clusters items by the selected column's value inside each existing group table. It does not create temporary group headings or replace the normal board table. Matching values are adjacent, with blanks last. Equal-value items retain their current relative order. Entire rows move together so cell associations and item UUIDs remain intact.
- Original group membership and saved item order are not changed. Normal column widths, header controls, summaries, selection, and permission-controlled editing remain available. No extra edit permissions are granted.
- Toolbar Group by → Clear resets the grouping. The direction option controls the current grouping; selecting a column from the toolbar deliberately returns to the original board-wide projection. Show empty groups is unavailable in within-table mode because no synthetic groups are created.
- Grouping operates only on currently loaded, filtered, authorized records; no server-side grouping, persisted view settings or Excel export ordering changes are introduced. An active Sort is applied before clustering, so grouping determines primary order and sort order is retained within ties.
- Interpretation of the reference: group matching values within existing tables, not independently move cells out of their respective rows. Blank values last is an implementation choice retained from the existing grouping logic.

Verification: reconstructed Revision 119 baseline: 183/183 board acceptance tests. Updated source: 190/190, including static module linking, seven new grouping tests, and normal table renderer markup. Live authenticated CRM, full browser integration and production build not tested.
