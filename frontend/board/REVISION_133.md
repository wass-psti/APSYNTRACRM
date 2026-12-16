# Revision 133 — preserve global header and match opened-row highlight

Apply over Revision 132 (overlay paths are relative to repository root). No backend changes or migrations. Hard-refresh after updating.

- The ordinary item drawer starts at the measured bottom of the global `.topbar`, rather than covering it. The topbar is sticky while the drawer is open; the drawer extends to the bottom of the viewport. Header and workspace ResizeObserver, window resize and captured scroll listeners update geometry and are cleaned up on dismissal. Mobile retains full-width drawer beneath the header. The transparent modal backdrop still preserves existing dismissal/focus and member-dialog behavior; this change does not make background header controls interactive while the modal is open.
- Direct screenshot pixel sampling: current dominant row fill RGB(0,115,234) / #0073EA; reference RGB(204,229,255) / #CCE5FF. Opened rows now use a dedicated light-blue token, with #314C70 as a dark-mode adaptation. Existing global accent, checkbox selection and status cell styling remain separate.
- The CSS cache version is bumped to 133.

Validation: 246/247 board acceptance tests passed, including three new revision tests. The previous unrelated Formula column icon assertion still fails. A Chromium fixture using the actual bundled styles, board styles and item-drawer markup measured header/drawer y=54, exact light-blue fill and unchanged checkbox state; also verified header resizing, sticky scrolling, dark-mode fill, mobile width and bottom boundary. Fixture uses simplified sample board/header markup, not authenticated production; full application visual parity and live deployment are not verified.
