# CP-BOARD-PROFILE-NOTIFICATIONS-21 — Notification controls and muted boards

This increment refines the existing Boards Profile notifications without replacing the product's identity or copying third-party artwork. It retains the legacy profile module and the existing APSYNTRA semantic theme/outline icons.

- A unified system-notifications header contains the in-app and email bulk menus, refresh, and messaging-provider setup controls. The header and checkboxes use one shared alignment grid; controls wrap on smaller viewports.
- The desktop switch labels both states, describes actual browser/OS requirements, reports the signed account and browser state, and prevents competing mutations while asking for permission. Preference writes still use the existing revision-checked RPC and refresh the notification host.
- The entire muted-board header toggles its accessible disclosure, with a centered original empty-state icon, persistent personal saved board mutes, unmute, and bounded pagination. The authoritative count includes only accessible personal mutes and remains stable across pages.
- Slack and Microsoft Teams setup buttons provide honest setup information with hover/focus tooltips. No provider connection is fabricated: the project has no registered, authenticated Slack/Teams delivery adapter. Production app registration, tenant/workspace consent, secure account binding, token storage and actual provider dispatch are a separate prerequisite; no credential input or arbitrary webhook is exposed.
- In-app, email and desktop preferences remain independent. Unsupported event types remain unavailable. No changes are made to the existing email worker or event delivery rules.

## Database rollout

Apply `sql/cp-board-profile-notifications-21/apply.sql` after the existing mention-preference migrations. It adds `mutedTotal` to the existing signed snapshot only, using precisely the same actor, workspace and ordinary board visibility predicate as the paginated list. Existing per-board reads use a null aggregate. No user data is migrated or altered, no new client grants are added, and old clients ignore the additive field. Older backend versions retain the existing page-count fallback.

## Validation

The profile browser fixture validates header/menu controls, provider setup disclosure and Escape, desktop permission denial and persistence, full-header keyboard activation, unmute, empty state, exact pagination totals, and responsive layout; screenshots are produced by the existing GitHub workflow. The separate disposable PostgreSQL fixture verifies 52 accessible mutes, 50/2 pagination, foreign and inaccessible board exclusion, per-account isolation, post-unmute projection, and private function privileges. No test sends real external messages.
