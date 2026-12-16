# Revision 51 — My permissions close tooltip
- Based on the uploaded board (49).zip, which contains Revision 50.
- Close button displays a charcoal, white-text, arrowed “Close” tooltip on hover or keyboard focus. No layout shift; stays in the native dialog top layer. Narrow screens place the tooltip below the button to avoid viewport clipping.
- Existing close action, permission row highlighting, caret suppression, and authorization logic are retained. Feedback remains omitted. No app.js integration, backend, or dependency changes.
- Replace frontend/board with the included board folder and refresh the application.

## Validation
- Isolated Chromium fixture using the bundled renderer and stylesheet: 1440×900, 1024×768, 390×844 and 540×600. Hover, pointer exit, keyboard focus, tooltip centering and viewport bounds, unchanged button position, Enter/click/Escape closing all passed.
- JavaScript syntax and direct permission category/gate assertions passed.
- Full acceptance command: 3 tests passed; 5 test files could not load because the board-only package excludes CRM modules (including data.js and profile-avatar.js). Full CRM integration and live authenticated operation remain untested.
