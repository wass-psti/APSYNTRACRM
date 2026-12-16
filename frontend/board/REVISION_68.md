# Revision 68 — Compact board header

Apply over Revision 67. The activity graph shortcut is removed; the current user's avatar is now the activity-log shortcut using the existing guarded `board-activity` action. Discussion and Options are borderless at rest, with hover/focus highlights. Invite and Copy Link share one 32px-high border with a single divider. Copy Link uses a horizontal chain icon. Existing avatar hydration and initials fallback remain in use; avatar paths are validated against the signed user's ID.

Verification: 11 existing Node tests passed (board invite/header and options). Isolated Chromium fixture with the actual bundled and board CSS verified button borders, dimensions, avatar click dispatch, discussion click dispatch, copy-link click dispatch, tooltips and mobile header bounds. Downstream actions were stubbed; no live CRM or Supabase validation. No app.js or database change.
