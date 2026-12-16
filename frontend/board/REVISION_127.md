# Revision 127 — Expanded group heading spacing

Apply over Revision 126. CSS-only change; no database or application JavaScript modifications.

The reference image has an approximately 4 px horizontal gap between the right edge of the 24 px three-dot highlight and the left edge of the table color stripe. The chevron is approximately 21 px to the right of the stripe's left edge, and the header controls are approximately 20 px above the top of the table. The previous CSS used a -19 px gutter and a uniform 7 px gap, plus 36 px header height and 7 px bottom margin.

New ordinary desktop header layout: -28 px gutter, 3 px general gap and 11 px additional menu-to-chevron margin, 32 px header height, 4 px bottom margin. The inline rename placeholder uses the same spacing, so the chevron stays aligned. Small viewports keep the existing non-negative gutter and use a smaller menu gap to avoid offscreen controls. No collapsed-summary or managed-application layout is changed.

Isolated Chromium fixture using the actual base stylesheet, board stylesheet, group-menu markup and representative heading/table markup: menu-to-stripe gap -5 to +4 px; chevron center 23 to 21 px right of stripe; menu center 25 to 20 px above table; 24 x 24 px target unchanged; hover/idle geometry stable; inline edit chevron alignment matches; narrow 390 px viewport menu stays within group region. The fixture is not an authenticated production board.

All 224 board acceptance tests passed (`node --test frontend/board/acceptance/*test.mjs`). This count covers that glob only; prior revision totals may include other test directories. No production build or authenticated CRM test performed.
