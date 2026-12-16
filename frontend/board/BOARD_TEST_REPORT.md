# Reference spacing revision 4 — validation

- 103 targeted Node tests passed, including supplied board presentation, virtual window, selection, scrolling, inline and column tests selected by filename. This is not the complete repository suite.
- Chromium fixture used actual boardTable renderer, source-compatible shell/toolbar markup and original bundled CRM CSS plus the replacement CSS. Checked light/dark at 1857, 1639 and 390px; all six configurations passed. Measured 40px desktop inset (12px narrow), 91px Search, 36px rows, equal widths across empty and populated groups, unchanged 424/140/140/152px sample data columns, matching group accents, zero page overflow. Included an editable cell and synthetic long URL. Fixture is not authenticated CRM runtime.
- Live Supabase, full Vite build and exact Windows browser zoom were not tested. Existing layout preferences can affect actual column widths. Restart Vite and hard-refresh the page to ensure the new CSS is loaded.

## Revision 5 verification
- Node syntax checks: app.js and board-title-info.js passed.
- Installer applied to supplied APSYNTRACRM-main.zip snapshot and reran without duplicate changes.
- 26/26 tests passed (board title info, Monday presentation, board card lifecycle, board collaboration).
- Isolated Chromium fixture using actual bundled CSS and rendered title markup: 1568px light, 390px light/dark; popup bounds, star toggle, Escape and outside-click dismissal passed. Fixture initialized the same session scope as the renderer. Not authenticated end-to-end testing.
- No live Supabase metadata write or notification delivery verified. Existing signed authorization remains authoritative.

## Revision 8 checks
- Node 22.16.0: board-title-info.test.mjs, 5/5 passed (including tooltip markup and invalid-scope case). Updated one inherited assertion to reflect the existing notification default label.
- Chromium fixture using actual rendered board-title markup and original CRM CSS: 1568px light, 390px light, 390px dark passed hover, containment, toggle text, pointer leave, and keyboard focus checks.
- No live authenticated Supabase testing; no change to favorite storage or notification delivery.

## Revision 9 checks
- Board title unit tests: 6/6 passed; existing card lifecycle tests: 15/15 passed.
- Installer verified on original supplied app.js and on Revision 8-integrated app.js; identical resulting file, syntax check and idempotent repeat passed.
- Chromium isolated fixture with original bundled CRM CSS and board UI CSS at 1568px light, 390px light/dark: panel 340/336/336px tall, all metadata rows 48px; bounds, inline edits with mocked save callback, cancel, blank title, failed save, and notifications opening/closing passed. This is not a live Supabase write test.

## Revision 10 validation
- Board title info tests: 9 passed, including three new tests for current-account avatar matching, cross-account/workspace isolation, invalid paths and removed photos.
- Profile avatar/client/sync tests from supplied CRM source: 19 passed.
- Existing integration installer: successful on original app.js; second invocation idempotent; patched app.js syntax check passed.
- Browser navigation blocked by the sandbox; alternate isolated rendering attempt timed out. Visual expansion and actual image hydration are not verified in the browser for this revision. Live Supabase photo loading and edits were not tested.

## Revision 12 validation
- 16/16 targeted tests passed in the extracted APSYNTRA frontend context (board-options, board-title-info, Monday presentation). Corrected a prior notification test assertion to check rendered SVG paths instead of internal icon identifiers.
- Original app.js integration (title installer followed by options installer), repeat options installer and patched app.js syntax check passed.
- Chromium isolated fixture at 1200×850, 390×844 and 1200×600: panel bounds, submenu positioning, Import activities dispatch, Notifications dispatch and Escape passed. The fixture exercised the actual options module and board stylesheet, with stubbed downstream action callbacks.
- Live authenticated CRM, actual import transactions, production Vite build and downstream fullscreen/notification behavior were not tested. No backend schema or access changes.

## Revision 13 verification
- `node --check presentation/board-options.js`: passed.
- `node --test acceptance/board-options.test.mjs`: 4 passed, 0 failed.
- Chromium isolated fixture using original APSYNTRA bundled CSS and the actual menu renderer/event handlers: 1280x900 and 390x844, light and dark. Settings, More actions and View archive/trash open; every visible option row has computed border width 0px and box-shadow none; Invite retains its border. Passed.
- No authenticated CRM/Supabase test performed.

## Revision 14
31 targeted Node tests passed (activity, cursor-reader, board-title, new activity facets/export). Chromium isolated fixture with original CRM bundled CSS passed at 1560x860 light/dark and 390x780 light: drawer sizing, filter and person menus, search, timestamp/full-text tooltips, XLSX download. Generated workbook opened with openpyxl; formula-like values remain strings. App.js syntax and installer idempotence checked on uploaded repository. No authenticated Supabase session or production writes tested. Cursor reader remains disabled by existing feature flag.
