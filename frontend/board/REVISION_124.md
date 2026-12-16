# Revision 124 — Group title editor and group-menu placement

Apply this overlay to a staging copy of Revision 123. Replace the matching paths; no SQL migrations or new packages are included. Hard refresh after deploying.

## Changes
- Ordinary-board inline rename preserves the chevron, existing group color, and count; a compact 26px blue-bordered editor replaces visible Save/Cancel buttons. Enter or leaving the field commits via the existing signed compare-and-swap rename writer; Escape cancels. Blank names are invalid. During the request the input is read-only. Legacy/module board rename forms remain unchanged.
- The group color swatch is display-only. No new group-color mutation is introduced.
- The ordinary group three-dot control is 24px square and uses a pale-blue active highlight with dark dots.
- Group menus use side-aligned top-layer placement (right preferred, left if necessary), with height limited by the actual viewport rather than the generic 370px cap. Short viewports retain scrolling. Generic action menus and column menus retain their existing placement. The native fallback does not have the same measured collision handling.
- Existing unavailable group operations stay disabled. No new duplication, move, subitem, archival or color-edit functionality.

## Verification
- 211/211 board acceptance tests passed, including 6 new tests and the static frontend module-link test. JavaScript syntax checks passed.
- Isolated Chromium with actual CSS and presentation/controller code measured a 24x24px trigger, a 264x561px menu directly to its right at equal top coordinates, all rows visible without overflow on an 850px-tall viewport, scrolling on a 420px-tall viewport, and a 26px editor with visible color swatch and no action buttons. The fixture used example data and a local CSSOM sheet in place of same-origin linked-sheet discovery. Full-page HTTP navigation was blocked by browser policy; authenticated persistence, production CSP and complete app build were not tested.

## Staging acceptance
1. Rename a group by title click and through Rename group. Press Enter, verify the persisted title after refresh. Repeat by clicking outside; verify Escape cancels, invalid blank input is rejected, and permission/conflict errors do not silently report success.
2. Verify the menu opens directly beside the three dots and all options are visible when the viewport fits. Confirm scrolling at short screen heights, outside click and Escape dismissal, and unchanged column menus.
3. Verify the existing count visibility preference, selection, collapse and group export still behave as before.
