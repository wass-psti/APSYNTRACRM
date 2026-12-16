# Revision 92 — Filter geometry and Advanced dropdown refinement
Apply over Revision 91. Scoped to the ordinary-board Filter toolbar.

- Corrected the CSS cascade: the shared summary hover and padding selectors had greater specificity than the Revision 91 overrides. The summary and its split control now share their intrinsic width in every state, including when a filter count is present.
- Left-aligned advanced column icons and labels; retained actual authorized columns and existing unsupported-subitem notice. Updated time/date icon to match existing Sort glyph.
- Advanced panel width 830px when space permits; selectors approximately 170/135/366px. Popup gap 4px. Compact single-line dependency prompts, horizontally scrollable when narrow.
- No change to filter evaluation, save behavior, permissions or database schema.

Validation: 45 toolbar unit tests; isolated Chromium fixture using actual CRM bundle, board stylesheet, renderer markup and filter controller. Local HTTP navigation was blocked; fixture loaded in memory. Measured prior hover outer/inner widths 110.14/94.14px, corrected 94.14/94.14px. Tested idle, hover, opened, active count, mobile bounds, icon alignment, empty states and Escape. Not tested with authenticated live CRM. Scrollbar visibility is browser/OS dependent.
