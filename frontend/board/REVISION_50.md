# Revision 50 — Permission hover and caret suppression
- All permission body rows receive a full-width theme-aware gray hover highlight, including the Notes cell. The table header does not highlight.
- The read-only dialog is explicitly non-editable; caret painting is disabled within it. Category cards, artwork, navigation controls and pagination indicators cannot select text. Decorative SVG art is excluded from pointer hit testing.
- Table text selection and keyboard focus indicators remain available. The browser-wide caret browsing setting is not changed.
- No permission calculations, authorization checks, backend or dependency changes.
