# CP-BOARD-PROFILE-NOTIFICATIONS-25 — Board Profile Notifications reference refinement

This follow-up supersedes the CP24 presentation while leaving the signed settings contracts intact. The supplied, authorized design references are the visual acceptance criteria.

## Visual implementation

- At a 1920px desktop viewport, use the 32px top/left modal inset, 88px profile header, 280px sidebar, 24px body inset, and maximum 1200px notification content. Maintain a separate scrolling settings pane.
- Restore Notification title, subtitle, feedback action, desktop notification prompt, System Notifications heading, inline In APSYNTRA and Email menus, and compact Teams/Slack connection actions.
- Shared channel alignment: 158px in-app and email columns and a 136px integration rail; 68px event rows, 16px checkboxes, thin section separator rules, and the reference group order.
- Use the existing app body/title fonts and pinned Lucide registry, including color-coded provider equivalents. No screenshots or screenshot fragments are embedded in production.
- Restore the reference row copy, with APSYNTRA-specific wording where actual behavior differs. Maintain a required Reminders section, because APSYNTRA supports scheduled update reminders.
- Floating help bubbles support hover and keyboard focus; distinguish required versus unavailable settings, with clamped positioning, directional pointers, and Escape/scroll dismissal.
- Desktop permissions prompt, lower switch, muted-board count and expansion retain functionality. No separate provider card or event filter remains.
- The feedback control opens a local draft that users may copy for their CRM administrator. There is no signed feedback-submission endpoint; the interface does not claim to submit feedback.
- Responsive layouts preserve readable columns and access on narrow devices; dark mode inherits the CRM theme.

## Backend and rollout

No SQL, database policy, credential or production configuration changes. All existing user preference values and supported event semantics persist. In-app mentions remain editable; scheduled reminders remain required. Unavailable events, including unsupported external products, are visibly disabled and never saved as enabled. Email and provider delivery state is signed; the real OAuth application registrations from CP23 remain required. The cache versions move to 25.

## Validation

The profile browser fixture checks the reference desktop geometry, inline header actions, dropdowns, group labels, disabled events, help bubbles, feedback draft, mobile scrolling, signed saves, OAuth authorization and connection lifecycle, desktop permissions and mute pagination. It captures 1920×917 reference top/middle/bottom, menus and disabled tooltip screenshots, as well as existing mobile and muted-board states. Tests use synthetic signed service responses; production OAuth consent and delivery are not simulated as verified live functionality.
