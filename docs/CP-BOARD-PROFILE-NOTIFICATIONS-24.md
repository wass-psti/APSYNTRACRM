# CP-BOARD-PROFILE-NOTIFICATIONS-24 — Notifications refinement

This is a scoped APSYNTRA UI refinement. The supplied screenshots informed usability and control requirements, not a reproduction of another product's proprietary visual design. The CRM retains its semantic theme and pinned Lucide icon registry.

## Changes

- Separate actionable Teams/Slack connection cards with visible, signed connection readiness and OAuth status. Previously the provider actions reserved an unused fourth column throughout the event matrix.
- Three aligned table columns, distinct group bands, tighter row spacing, clear event tiles and consistent descriptions. Text describes the actual APSYNTRA event sources.
- An All events / Available only filter, computed from the signed notification projection and existing channel capabilities. Filtering does not alter saved preferences or bulk-selection semantics.
- Single viewport-clamped help tooltip on pointer hover or keyboard focus, dismissed on scroll, resize, focus departure or Escape. Tips explain reminder requirements, unsupported delivery, browser permissions, and provider status.
- Keyboard navigation between the existing bulk-action buttons. Existing email and in-app save contracts, desktop permissions, muted-board pagination and CP23 OAuth remain unchanged.
- Mobile layout stacks messaging cards and retains all three event columns without horizontal scrolling.

## Backend and rollout

No Supabase migration, credentials, or production configuration changes are necessary for this presentation-only revision. The provider-registration requirement from CP23 still applies. Unsupported security, campaign, automation and external product events remain unavailable; the UI does not promise features absent from APSYNTRA or silently change mandatory/optional notification policies. Existing user preferences are not rewritten.

The app's import and scoped stylesheet cache versions move to 24. Merge through the normal review/build/deployment process.

## Validation

The existing profile browser fixture now checks the separate connection rail, filter semantics, viewport-contained tooltip, keyboard bulk actions, responsive layout, and ongoing notification and OAuth workflows using synthetic signed-service responses. The Node regression suite covers the existing projection, notification sources, and email/provider workers. Real third-party OAuth consent requires administrator registrations.
