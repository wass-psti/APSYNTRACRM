# CP-TT-BANNER-01 — TimeTracker page banners

Every TimeTracker page opens with one full-width banner: the page title (Clock: the live
greeting) centered, one short description centered under it, and decorative artwork.
The banner replaces each view's own small, left-aligned title and description; the view's
action buttons (Refresh, + File Overtime, Export, + File Leave, …) stay, aligned right.

## Artwork

Static SVG files in `frontend/assets/tt-banners/`:

| File | Used on |
| --- | --- |
| `waves.svg` | every page (stretched across the banner; keep the middle clear for the title) |
| `overview.svg` `clock.svg` `employees.svg` `log.svg` `ot.svg` `leave.svg` `reports.svg` `calendar.svg` `hours.svg` `team.svg` `monitor.svg` `gps.svg` | the matching page (icon card, right side) |

To use your own design, replace a file with one of the same name. Keep:

- **Format:** SVG preferred (sharp at any size, tiny). PNG/WebP also work if you change the
  extension in `TT_BANNER_ART` / `bannerArt()` in `frontend/time-tracker-ui.js`.
- **Icon cards:** 120 × 100 aspect ratio (shown 112 px wide on desktop, 76 px on tablets,
  hidden on phones).
- **Waves:** 1000 × 140 aspect ratio with `preserveAspectRatio="none"`; decoration on the left
  and right thirds only.
- **Size:** keep each file small (the current set is ~8 KB in total).

## Performance

- The art is two `<img>` elements per banner with fixed `width`/`height` (no layout shift),
  `decoding="async"`, and `aria-hidden`. Files are fetched once and cached.
- No CSS image URLs (the CSS bundle policy forbids `url()`), no JavaScript, animation,
  filters or shadows on the art; the banner uses `contain: layout paint`.
- Descriptions are static text in `TT_PAGE_DESCRIPTIONS` (`frontend/time-tracker-ui.js`).

## Phone layouts

`frontend/apps/TimeTracker/time-tracker-phone.css` (≤ 720 px) holds layout only, no colours: reference
tables and the Attendance Log show each row as a card, using the `data-label` on every cell, and the
month fits seven columns.
