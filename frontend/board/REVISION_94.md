# Revision 94 — Filter active-state styling and Advanced Filter new-group layout

## Changes
- Keep the **Filter** toolbar button in the same light-blue active state as **Sort** while its menu is open.
- Prevent the open Filter button from shifting to a darker blue or gray on hover.
- Render **New Group** in Advanced filters using a separate light-gray group box.
- Use the **And / Or** selector on the first row of added groups instead of showing `Where`.
- Keep the nested group's `+ New filter` action inside the gray group box.
- Keep the root `+ New filter` and `+ New group` actions outside the nested group box.

## Files
- `frontend/board/presentation/toolbar-filter.js`
- `frontend/board/presentation/monday-board.css`
- `frontend/board/acceptance/toolbar-filter.test.mjs`

## Verification
- `node --test frontend/board/acceptance/toolbar-filter.test.mjs` → passing locally in isolation.
