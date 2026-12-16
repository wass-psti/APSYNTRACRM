# Revision 96 — Nested advanced filter hover contrast

Apply after Revision 95. CSS-only overlay.

- Give nested `+ New filter` and remove X buttons a visibly contrasting hover background (`#e7e9ef`), returning to transparent when the pointer leaves.
- Use `#454858` in dark mode and apply the same affordance for keyboard focus-visible.
- Retain the existing dimensions, group layout, disabled controls and filter logic.

Verification: isolated Chromium fixture with Revision 95 markup, controller, icon and CRM stylesheets. Before: group background rgb(245,246,249), both hover backgrounds rgb(244,245,248). After: both light and dark hover colors verified, mouse-leave reset and unchanged light-mode dimensions checked, adding/removing rows and keyboard focus verified. Full authenticated CRM deployment not tested.
