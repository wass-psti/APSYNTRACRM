# Revision 81 — Toolbar overflow and Pin columns

- Replaces the ordinary-board toolbar overflow with the five reference menu entries. Pin columns is functional; Header height, Item height, Conditional coloring and Default item values are disabled pending implementation.
- Uses visible item columns in their effective table order. The first column remains locked. Checking a column pins the contiguous prefix; unchecking it unpins that column and all following ones. The menu count excludes the mandatory first column.
- Cumulative hover preview, data-type icons, existing tooltip integration, active selection highlights and viewport-aware menu positioning.
- Freezes the corresponding ordinary-board table header, item and summary cells, including virtualized item rows. Actual rendered header widths determine sticky offsets. On narrow screens, excess selected columns remain scrollable to avoid making data unreachable.
- Pins are temporary, scoped to the active actor/workspace/board; not saved across page reloads or board switches. No database or authorization changes. Application-managed boards retain their original toolbar overflow. Existing refresh and collapse/expand actions remain in the header Board options menus.
- Grouped projections, collapsed rollup tables, generic subitem pinning and Save as new view are not implemented.

Validation: 40 targeted Node tests and isolated Chromium fixture checks (menu, cumulative selection and hover, unpin, count, horizontal scroll and narrow-screen fallback). Full CRM build and live authenticated integration not tested.
