# Revision 121 — Unsupported Group by tooltip

Apply over Revision 120. Adds the exact `Column type not supported` tooltip to disabled Group by entries in the ordinary column-header menu. Uses the existing menu tooltip renderer (left preferred, right fallback at viewport edge) and existing keyboard focus support. Does not alter capability checks, data, grouping algorithms or write permissions.

Files: `frontend/board/presentation/column-header-menu.js`, `frontend/board/acceptance/column-group-tooltip-revision121.test.mjs`, this note.

Verification: reconstructed Revision 120 from supplied Revision 55 source and successive overlays; all 193 board acceptance tests passed (including 3 new tests). JavaScript syntax checked. Chromium fixture timed out; browser and authenticated integration not verified. No database migration or additional dependencies.
