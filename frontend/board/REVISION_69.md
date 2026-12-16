# Revision 69 — Board action toolbar restyle

Updated the main board action toolbar to more closely match the supplied Monday.com reference.

## Included changes
- Replaced the generic `＋ New item` button with a split-style primary action button.
- Changed the label to use the current primary item label (e.g. `New activity`).
- Restyled Search to the compact Monday-like light pill input.
- Restyled Person, Filter, Sort, Hide, and Group by controls with compact icon + label summaries.
- Restyled Filter as a split-summary button to better match the reference hover behavior.
- Restyled the toolbar overflow (`...`) button.
- Added custom hover tooltips for Person, Filter, Sort, Hide, and Group by through the shared board tooltip system.

## Files changed
- `frontend/app.js`
- `frontend/board/presentation/presentation.js`
- `frontend/board/presentation/monday-board.css`
