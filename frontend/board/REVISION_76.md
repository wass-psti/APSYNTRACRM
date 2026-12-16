# Revision 76 — Sort row expansion and drag placeholder

Implements the next-pass sort-panel interaction requested after Revision 75:

- `+ New sort` now adds a second sort row directly below the first rule.
- Additional rows render the left drag grip, column selector, direction selector, and trailing remove `X`.
- Sort rows are draggable and show a semi-transparent dragged row plus a dashed placeholder slot while reordering.
- Existing single-row sort behavior remains intact; the first populated rule continues to drive actual sorting.
- Legacy sort-panel markup expectations remain backward-compatible for the acceptance tests.

## Files changed
- `frontend/app.js`
- `frontend/board/presentation/toolbar-search-sort.js`
- `frontend/board/presentation/monday-board.css`

## Notes
- Saved views remain presentation-only.
- Multi-rule UI is supported visually, with first active rule controlling current dataset sorting.
