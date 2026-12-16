# Revision 103 — Profile Schedule year navigation tooltips

Apply over Revision 102. Adds a decorative 18px palm-tree SVG next to Time off, and uses the existing CRM quick-tooltip controller for Previous year and Next year, with top placement and keyboard focus support. Removes duplicate native titles on those buttons. Raises the shared tooltip above the Profile backdrop while the profile is open, and uses 24px year buttons with theme-aware gray hover backgrounds.

No data, permissions, PTO validation or backend changes. PTO saving remains unavailable.

Validation: `node --test frontend/board/acceptance/creator-profile.test.mjs` (10/10), `node --check frontend/board/presentation/creator-profile.js`, isolated Chromium fixture using the actual profile renderer/controller, shared tooltip controller and CRM board stylesheet (both tooltips, stacking, hover, mouse leave, keyboard focus, year navigation and dark mode). Full authenticated CRM and production deployment not tested.
