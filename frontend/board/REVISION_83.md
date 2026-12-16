# Revision 83 — Conditional coloring reference refinement

Apply over Revision 82. The Conditional coloring panel now uses a single horizontal desktop rule row, 36-color popover, column icons, searchable column/condition/value lists, inline clear and per-rule remove controls, dependency prompts and drag/keyboard rule reordering. Color rules are evaluated in the new order (last matching rule wins). Alt+Up/Down on the grip also reorders rules. The palette is sampled from the supplied compressed reference image; its original colors are not independently known.

The existing height/pin settings and temporary board-scoped coloring are preserved. Column choices remain restricted to the actual loaded authorized item columns; synthetic Group and Last updated choices and subitem coloring are not added. Value choices remain limited to 200 distinct loaded values. Save to this view and feedback remain disabled; the tooltip has no Learn more destination. No database migration or app.js replacement is needed.

Validation: 29 targeted Node tests passed; isolated Chromium fixture passed palette, column dependencies, searchable empty states, applying rules, pointer drag and keyboard reorder, clear and mobile panel width. Full authenticated CRM integration and full build not tested.
