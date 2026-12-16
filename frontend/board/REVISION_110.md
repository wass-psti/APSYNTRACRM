# Revision 110 — Column header sort clipping correction
Apply over Revision 109, preserving overlay directory paths.

- The existing sort control straddles the header border, but the horizontal scroll wrapper clipped its upper half. Reserve 12px of vertical room inside that wrapper with a compensating negative margin and a flow root to prevent margin collapse. Preserve horizontal scrolling and existing header position.
- Keep the sort circle centered independently of the widths of clear and save buttons.
- Prefer above-anchor tooltips for Sort and Save, using the existing shared tooltip controller. Its viewport fallback remains intact.
- No changes to sorting state, signed APIs, or save availability.

Validation: six Node column-header tests passed; isolated Chromium fixture with existing board stylesheet and tooltip controller reproduced clipping, confirmed both button halves hit-testable, unchanged header y-coordinate, tooltip above, active-state centering, and horizontal scroll. Full live CRM integration not tested.
