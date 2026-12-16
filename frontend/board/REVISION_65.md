# Revision 65 — Manage duplicates selector states

- The clear control is hidden (including its layout and keyboard focus) until a supported column is selected. It is a separate native button, with a gray hover highlight.
- Clicking or keyboard-activating clear resets the column, closes the menu and disables Search.
- The chevron points up when the selector is expanded and down when closed, using the existing aria-expanded state.
- Selected option exposes aria-selected. Existing duplicate scan remains presentation-only. No API, SQL or permission changes.
