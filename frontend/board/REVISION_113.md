# Revision 113 — Frontend startup recovery
Apply over Revision 112. Only the column header menu module and its regression tests are replaced.

Root cause reproduced in reconstructed Revision 112: presentation.js imports renderColumnHeaderSort from column-header-menu.js, but Revision 112 replaced that module and removed the export (and headerSortIcon). ES module linking fails before app initialization. The replacement also changed menu action/attribute contracts and ignored the signed host's add-column tiles.

Fix: restore the Revision 110 menu module (unchanged through Revision 111), retain the Revision 112 formula configure entry for authorized editable columns, use the existing Board options gear path and a circled fx icon. Preserve all previous action guards and sort behavior. Formula builder code and CSS from Revision 112 remain in place; saving and AI are still not connected. No database or CSP changes.

Verification: static application module graph linked (292 modules); targeted header, picker, status and startup tests run; Chromium full-page navigation blocked by environment policy. No live Supabase or complete production build test. If startup still fails after replacement and hard refresh, inspect DevTools Console for the first red error.
