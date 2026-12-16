# Revision 87 — Conditional coloring drag parity and save affordance

Apply after Revision 86.

Changes:
- Conditional coloring now mirrors Sort by reordering behavior.
- The grip is disabled when there is only one condition.
- Pointer reordering only starts when there are at least two conditions.
- The dragged rule keeps its own slot and fades in place, matching the Sort by interaction model.
- Removed the feedback icon next to the save control in the Conditional coloring panel.
- Added the disabled save affordance with tooltip "No changes were made" when the panel is still in its default unchanged state.
- Once a rule is meaningfully changed, the panel shows the active "Save to this view" button again.

No persistence implementation or database changes.

Validation:
- `node --test frontend/board/acceptance/toolbar-display-options.test.mjs`
