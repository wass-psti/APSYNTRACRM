# Revision 33 — Discussion update options

Based on Revision 32. The menu now has inset gray hover rows, grouped separators, and an active blue three-dot trigger. Notification and bookmark labels toggle locally. Pinning moves the existing card to the top, adds a header badge, and preserves existing reply drafts while reordering. Unpinning removes the badge and restores chronological ordering. Delete opens a native HTML dialog with custom CRM styling above both the drawer and board, with Cancel, close, Escape, and explicit Delete actions. The composer also expands on click/input after a previous submission.

This is still a drawer-scoped preview: notification delivery, persistent bookmarks/pins, shared update links and server deletion are not connected. Copy link is intentionally unavailable. The confirmation is centered horizontally in the viewport near the top. No backend or permission changes.

Validation: 36 existing Node tests, installation export/marker verification in the supplied CRM source fixture, and Chromium menu/toggle/pin/delete/hover tests at 1560x900, 390x780 and 320x500. Browser fixture used the bundled CRM CSS and an isolated discussion module with avatar helpers stubbed; no authenticated live test.
