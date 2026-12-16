# Revision 100 — Invite dialog current-account avatar

Apply over Revision 99. The invite dialog previously normalized only the board membership snapshot, whereas Board info already resolved the signed-in member's current avatar from account context. Pass the authenticated account context into membership normalization on initial open and refresh. Only the matching verified member, actor and workspace can use this reference. Explicit null preserves avatar removal; other members keep their own verified board references. The existing private signed-URL loader is unchanged.

Files: app.js, board/collaboration/people.js, tests/board-invite-header.test.mjs.

Validation: 37/37 invitation, profile-avatar client/sync and board-title tests passed. Additional board-people suite: 7/8 passed; one pre-existing source assertion for the old People & members menu text also fails with the unmodified Revision 99 app.js (last supplied by Revision 90). Full combined result: 44/45. JS syntax verified. Live storage, authenticated account and actual avatar image loading were not tested. Other members with absent avatar references still require authorized backend data. No database changes.
