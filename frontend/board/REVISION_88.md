# Revision 88 — Conditional coloring visual fixes

Apply after Revision 87.

Changes:
- Restored the remove `X` affordance for every conditional-coloring rule once there is more than one rule.
- Increased the remove-column slot so the `X` icon is visible and aligned next to the Value field.
- Centered the wide Conditional coloring panel under the 3-dots trigger instead of leaving it offset to the left.
- Replaced the plain text help mark with a thin circled info icon closer to the provided reference.

Files:
- `frontend/board/presentation/toolbar-display-options.js`
- `frontend/board/presentation/monday-board.css`
- `frontend/board/acceptance/toolbar-display-options.test.mjs`

Validation:
- `node --test frontend/board/acceptance/toolbar-display-options.test.mjs`
