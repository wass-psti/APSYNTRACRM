# CP-TT-BANNER-01 / CP-TT-BRAND-02 — TimeTracker page headings

Every TimeTracker page opens with one heading: the page icon, the title (Clock: the live
greeting) and one short description. It replaces each view's own small title; the view's
action buttons (Refresh, + File Overtime, Export, …) stay, aligned right.

Icons are static 56 × 56 SVG files in `frontend/assets/tt-banners/`, one per page:
`overview` `clock` `employees` `log` `ot` `leave` `reports` `calendar` `hours` `team`
`monitor` `gps`. To change one, replace the file with one of the same name. They are plain
`<img>` elements with a fixed size and `aria-hidden`.

Descriptions are static text in `TT_PAGE_DESCRIPTIONS` (`frontend/time-tracker-ui.js`).

## Colours

| Colour | Meaning |
| --- | --- |
| Blue `#0756d8` | actions, selection, links |
| Violet `#7c4dff` | time worked (session ring, bar charts) |
| Mint `#14b892` | on time, passed |
| Amber `#e4a000` | late, needs attention |

Base values: `--tt-shell-*` in `time-tracker-reference-shell.css`, `--ttr-*` in
`settings-experience.css`. Phone layouts (≤ 720 px) are in
`frontend/apps/TimeTracker/time-tracker-brand.css`: reference tables and the Attendance Log
show each row as a card, using the `data-label` on every cell, and the month fits seven columns.
