# CP-PLATFORM-RENDER-STABILITY-01A.3 — Board Background Presentation Reconciliation

## Confirmed root cause
The board background-update path rebuilt the complete `[data-board-live-content]` subtree for every changed snapshot, even when the rendered markup was identical or compatible with the existing DOM. Before replacement it also disposed Material Sourcing and Fund Tracker registry hosts. The existing registry reconciler was used only for the sourcing tab.

## Implementation
- Compare the next board markup with the last presented markup before replacing DOM.
- Treat identical markup as a no-op.
- Attempt compatible registry reconciliation for all eligible board tabs, not only sourcing.
- Retain mounted React islands and patch compatible native text changes without detaching the host.
- Fall back to the existing replacement path only when the markup is structurally incompatible.
- Preserve existing editor, modal, details, popover, and scroll deferral behavior.

## Acceptance
- Identical board markup does not replace the live board content.
- Compatible native text updates preserve the mounted registry host.
- Registry hosts are disposed only when structural replacement is necessary.
- Sourcing operational reads continue to refresh after compatible updates.
- Existing selection, pagination, filtering, horizontal scrolling, and local-save behavior remain intact.
- No backend, database, permission, role, or financial workflow changes.
- No training or model-parameter update execution path is introduced.
