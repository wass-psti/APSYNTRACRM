# CP-CRM-HOME-03 — Favorites, phone home, where the CRM opens, outlined logo

## Favorites (CP-CRM-FAVORITES-01)

- A star on every app and board: dashboard, sidebar (on hover or focus), board catalogue,
  board title and the phone home. Filled = pinned by this account, empty = not pinned.
- Pins belong to the signed-in account in one workspace. The shared OJT login is one account,
  so its interns share its pins.
- `frontend/favorites.js` is the single store. Import it with the same `?v=` everywhere; a
  different address would create a second store.
- Database: `supabase/migrations/20270102160000_cp_crm_favorites_01.sql` (applied by hand) adds
  `private.apsyntra_user_favorites`, `apsyntra_favorites_read` and `apsyntra_favorite_set`.
  Until it is applied pins are kept on the device and saved to the account afterwards.
- A pin is a reference (`app:#/route` or `board:<uuid>`), never a permission. Screens show only
  what the signed navigation already lists.
- "Recently visited" is kept per account on the device and is not sent anywhere.

## Where the CRM opens (CP-CRM-LANDING-01)

`frontend/session-landing.js`:

| Situation | Opens |
| --- | --- |
| Phone: browser or app closed and opened again (away ≥ 1 min) | Home |
| Phone: page still in memory, away ≥ 30 min, no unfinished work | Home |
| Phone: refresh, or a tab the phone put to sleep, away < 30 min | the same page |
| Sign-in after an expired session, any device | Home |
| A link to another page, or an app-icon shortcut | that page |
| Computer, session still valid | the same page |

## Phone home

`frontend/mobile-home.js` and `mobile-home.css`: greeting, favorites card, clock, recently
visited, workspaces, then search and every app and board. The bottom bar floats;
`--apsm-nav-height` includes its margin.

## Logo (CP-CRM-LOGO-02)

`frontend/apsyntra-logo.svg` is the source of `apsyntra-logo.webp` and `assets/app-icons/`.
The A has its own white outline and no tile. `icon-maskable-512.png` and
`apple-touch-icon.png` have a white background because phones fill transparent corners.

## Checks

- `frontend/tests/favorites.test.mjs`, `session-landing.test.mjs`, `cp-tt-brand-02.test.mjs`
- `scripts/cp-crm-home-03-browser.mjs`
- `sql/tests/cp-crm-favorites-01-disposable.sql`
