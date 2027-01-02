# CP-BOARD-PROFILE-NOTIFICATIONS-26 — Desktop notifications and muted boards

## Scope
- Board profile → Notifications: compact desktop notification card, accessible Disable/Enable switch, reference-sized spacing, and a muted boards accordion with a live count.
- A small source-authored decorative SVG depicting a resting board and silenced bell is embedded only for the zero-board expanded state. It is not an extracted image or an external asset.
- Remove the Give feedback button and its placeholder UI, and the unavailable Agents notification group; retain the existing Reminders group.
- Existing signed notification, browser permission, mute/unmute, pagination, error, and persistence contracts stay intact. No migration or data changes.

## Acceptance
The browser regression verifies the off/collapsed, on/collapsed, and on/expanded states at a wide viewport, captures each state, and confirms card geometry, toggle position and accessible attributes, zero-count artwork and copy. It also covers populated boards, actual unmute mutation, keyboard expansion, browser permission denial, persistence, pagination, and mobile width. The fixture uses the existing simulated notification permission and signed-service contracts; actual browser settings still govern desktop delivery.
