# Revision 62 — View archive / trash submenu

Apply over Revision 61. Updated the existing Archive and Trash entries with 240px charcoal contextual tooltips, side arrows, viewport-aware placement, hover/focus states and dismissal on exit, scroll, resize and menu close. Both entries keep their existing history-tab commands. No changes to recovery data, permissions, mutations, or SQL. Tooltip descriptions reflect the current CRM recovery capabilities; deleted group recovery and 30-day automatic retention are not verified and are not advertised. Existing menu entries previously removed (including Give feedback) remain unchanged.

Verification: JavaScript syntax, 11 targeted Node tests, and isolated Chromium tests at 1280×800 and 390×844 (mock history loader). Full deployed CRM and live Supabase not tested. Apply the archive to the CRM root and replace only the included files.
