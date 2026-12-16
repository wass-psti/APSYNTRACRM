# Revision 89 — Stable Conditional coloring panel positioning

Apply over Revision 88.

## Cause and fix
The condition-change handler rerenders the toolbar, reopens its details element, and calls showDisplayPanel. The deferred native details toggle then invokes the generic positionToolbarPanel callback from installPinMenu. In Revision 88 that second call overwrote the centered offset with a left-aligned offset.

Centering is now handled in the shared positionToolbarPanel function whenever the overflow panel has mb82-wide. Both synchronous and deferred positioning calls therefore produce the same result. The panel remains clamped within the viewport. The duplicate positioning block in showDisplayPanel was removed. Normal overflow, pin, sort, and other toolbar offsets are unchanged.

## Validation
- 27 targeted Node regression tests passed (toolbar-search-sort and toolbar-display-options).
- Isolated Chromium fixture using the real CSS, original CSP, renderer, positioning and toggle handlers: Revision 88 shifted 398 px after adding a rule; Revision 89 stayed centered (0 px offset). Also checked palette selection, scope, column, value, adding and removing rows after rerender.
- Full authenticated CRM integration was not tested.
- No app.js, CSS, dependency, database or CSP changes. Saving shared views remains outside the scope.
