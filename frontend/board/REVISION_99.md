# Revision 99 — Board title highlight and owner invitation/profile panel

Apply after Revision 98. The board-title trigger uses a neutral gray background on hover/open. The verified board owner row opens the existing `board-share-preview` action; the Board info popover is dismissed so it does not appear above the invitation dialog.

The redesigned invitation dialog has a 606 × 650 px desktop target (viewport constrained), People-only tab, close hover, search hover/focus, member row hover, blue owner crown, disabled owner removal with explanatory tooltip, and a hover/click profile card with expandable Contact Details. Copy uses the browser clipboard API. The existing member/team search, workspace invite request, signed grant/revoke handlers and authorization checks remain unchanged. No Agents or feedback controls.

Only exact-board signed member names, avatars, board roles and authorized same-board directory email are displayed. The current signed data contract does not supply reliable job titles, phone numbers, time zones or global role badges for every member. The card does not invent these fields or read them from screenshots. The policy text does not claim that every workspace member can access the board. Existing workspace invitation footer retained.

Verification: 28 targeted Node tests passed; isolated Chromium fixture verified gray title hover, owner shortcut, desktop/mobile dialog, crown tooltip, profile and contact expansion, Escape and copy handler with a mock clipboard. Direct fixture navigation was blocked by environment administrator policy; the successful fixture used in-memory markup and styles, without live authentication or CSP verification. Full CRM deployment remains untested.

No app.js replacement, database migration or new dependency.
