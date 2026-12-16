# Revision 27 — Flush Format menu

Based on Revision 26. Remove the 8px vertical inset specifically from the Format dropdown, so the first and last hover backgrounds reach the popup edges. Keep hover-only row highlights, formatting typography, and all other menu padding and calendar positioning unchanged.

Verified using Chromium with the original CRM bundled CSS and a discussion fixture: first/last row edge clearance <= 1 CSS pixel, neutral selected row when not hovered, highlight on hover, persistent Bold state, and custom-time calendar bounds and navigation at 1560x860, 390x780, 320x500, and 260x400 in light and dark themes. No live authenticated testing.
