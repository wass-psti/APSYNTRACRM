# CP-PLATFORM-RENDER-STABILITY-01A.2 — FuelTrans Shell Preservation

## Confirmed root cause
FuelTrans `layout(content)` assigned a complete application-shell template to `root.innerHTML` on every render. The auto-refresh path reloaded the same route and called `layout()`, replacing the sidebar, toolbar, navigation links, and main content together even when only record data changed.

The existing refresh guard already avoids a refresh while an input, textarea, select, contenteditable control, or tracked dirty form is active. The remaining shell replacement still caused unnecessary DOM reconstruction during eligible background refreshes.

## Implementation
- Build the next layout markup off-DOM.
- Create the FuelTrans shell only on initial mount.
- Retain the existing shell, sidebar, toolbar, and navigation across later renders.
- Update active navigation and queue badges in place when the navigation structure is unchanged.
- Replace only the main-content subtree when its markup actually changes.
- Preserve the main-content scroll offsets and restore a stable focus target when available.
- Defer same-route content replacement while an editor is focused or dirty.
- Keep route changes functional by allowing the main-content to update when the route changes.

## Acceptance
- Repeated same-route refreshes do not replace the FuelTrans shell.
- Unchanged main content is not rewritten.
- Dirty or actively edited forms are not overwritten by same-route refreshes.
- Changed content updates without rebuilding the sidebar or toolbar.
- Navigation state and queue badges remain current.
- Main-content scroll offsets and recoverable focus are preserved.
- Existing refresh scheduling, ticket workflows, and API contracts remain unchanged.
- No database, role, permission, authentication, or financial workflow changes.
- No training, gradient descent, backpropagation, or model-parameter update path is introduced.
