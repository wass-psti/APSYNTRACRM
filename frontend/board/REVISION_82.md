# Revision 82 — Toolbar header height, item height and conditional coloring

Apply over Revision 81. Temporary presentation settings only; no database writes or migrations.

- Independent Header height and Item height: Single (36px), Double (72px), Triple (108px). Header and item height menus open to the left when space permits, with right or inline fallback. The virtual row window uses the current row height.
- Conditional coloring: Cell or Row, real loaded item columns, Is / Is not / Contains / Is empty / Is not empty, values from loaded records (first 200 distinct nonblank values), six predefined colors, add and remove conditions (up to 20). Last matching rule wins for each affected cell. Only complete conditions are applied. The palette and condition options were chosen for this implementation because their full expanded reference menus were not supplied.
- Changes are scoped to ordinary, ungrouped board tables in the current board session; no persistent saved view, subitem styling, grouped projections, collapsed rollup styling, or default item values support. Existing pinning retained. Existing status cell contents may retain their own colors over the cell background. Help tooltip has no external Learn more link.
- Verified: 30 targeted Node tests, JS syntax, isolated Chromium fixture for menu actions, 72px header, 108px item row, conditional rule selection/color, add/remove rules and mobile panel width. Fixture simulates app rerenders; live authenticated CRM and full application build were not tested.
