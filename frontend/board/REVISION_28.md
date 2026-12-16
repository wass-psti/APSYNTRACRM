# Revision 28 — Discussion update cards

Built from Revision 27. The empty composer collapses when focus moves outside it (including clicks elsewhere), while nonempty text, checklist/table/line content and attachment names keep it expanded. Toolbar and menu interactions do not discard a draft.

Update creates an explicitly labeled, drawer-local preview card, not a server post. Preview cards support rich-text display, checklists, reaction hover tray, plain-text replies, edit timestamps, pin/bookmark and delete. Reminder presets and the existing viewport-bounded custom calendar allow preview selection and cancellation; no reminder is delivered. Closing the drawer discards local previews after confirmation. No new browser storage, server writes, notifications, or permissions. Author is labeled You with an initial avatar. Copy link, mention-only notifications, update feed integration and scheduling actual publishing remain unavailable until backend implementation.

Verification: 29 targeted Node tests and module linkage/integration checks passed against an isolated supplied CRM tree. Chromium fixture using CRM bundled stylesheet: 1560x860, 390x780, 320x500 and 260x400 passed empty/nonempty composer collapse, update preview, reaction hover/select, reply, custom reminder bounds and confirmation, edit and delete. Live authenticated CRM not tested.
