# Revision 63 — Manage duplicates modal

- Enabled **More actions → Manage duplicates** in the Board options menu.
- Added `frontend/board/presentation/board-manage-duplicates.js`.
- Added Monday-style **Find and merge duplicate items** modal styling and interactions in `presentation/monday-board.css`.
- Matched the requested states for the column selector, dropdown list, info tooltip, unsupported-column tooltip, close button, and disabled Search button.
- Current implementation is presentation-only: selecting **Name** enables the Search button, while unsupported column types show the requested tooltip.
