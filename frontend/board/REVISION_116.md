# Revision 116 — Item ID Change column type submenu

Apply over Revision 115. This is a frontend-only presentation update.

- Adds Change column type below Add column to the right and above Column extensions, only for active Item ID columns and eligible imported Item ID candidates.
- Adds a cascading submenu titled Change [actual column name] column to: with Text, Long text and Numbers, yellow icons, hover highlights, keyboard navigation and existing viewport-aware positioning.
- All three targets remain explicitly disabled; hover/focus explains why. No conversion action is dispatched. Revision 114's database guard prohibits active ID type conversion, and its existing schema mutation contract also denies populated ordinary-column conversion. A separate reviewed transactional conversion contract is necessary before enabling these actions. No ID values, custom keys, registry records, or column configurations are modified.
- Existing Settings, Group by restrictions, ordinary Number menus and signed adoption workflow are unchanged.

Validation: `node --test frontend/board/acceptance/*.test.mjs` — 168 passed, 0 failed, including the static module graph test. Isolated Chromium fixture using the actual renderer and stylesheet verified submenu hover/open, hover styling, disabled click dispatch, and keyboard open/close. Full application build, authenticated integration and live database were not tested. Icons approximate the reference.

No app.js replacement, database migration or additional dependency is included. Revision 114's staging requirements still apply.
