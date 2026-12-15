# CRM modal dropdown review and regression coverage

## Verified cause

New Fund Request uses the common CRM modal, mounted under document.body next to
the CRM root, with its own scrolling form and fixed footer. The shared overlay
previously generated measured CSS rules only for descendants of the CRM root.
In a signed session the Fund Request category list was open but not in the
browser top layer, so the fallback was clipped by the wizard. The filter and
options also shared a sticky scrolling area.

## Shared fixes

- Keep the menu under its dialog in the DOM (native form and delegated events
  unchanged), but permit the browser top layer for recognized dialog owners
  outside the shell, including native dialogs. Preserve the existing fallback
  for other contexts. No broad z-index rule or CSP change.
- In searchable selects, keep the filter and result count above a dedicated
  options scroller. Keyboard navigation scrolls only the list; it no longer
  scrolls the parent modal. Native controls remain the value source.
- Keep existing viewport clamping, above/below placement, nesting, outside
  click and Escape handling. No application access or data change.
- Board Invite people and teams now share one foreground results surface instead of stacking two absolutely positioned lists in the clipped dialog.

## Audit scope and verification

Run `node scripts/cp-crm-ui-components-01b-coverage.mjs --csv` for the tracked
source inventory by application. It inventories menus/selects, native form
controls, autocomplete and explicit disclosures across all registered app
owners and shared shell/board surfaces. Matches are source locations, not a
count of reachable or signed-in controls. Inline disclosures and intentionally
native selects (for example, Teams filtering and Project Leads section
selection) are not forced into the overlay engine.

| Family | Evidence |
| --- | --- |
| New Fund Request, body-mounted CRM modals, native dialogs | `node scripts/cp-crm-modal-dropdown-browser.mjs`: actual wizard category filter, select/submit-value contract, separate option scrolling, native dialog option selection and Escape, and Board Invite people/team stacking in eight width/theme presentations. |
| CRM actions, filters and nested overlays | `node scripts/cp-crm-dropdown-02a-browser.mjs`: independent, nested and viewport-constrained top-layer surfaces in 18 width/theme presentations under strict style-attribute CSP. |
| Other native/standalone and bespoke application controls | Inventory reviewed; unchanged native controls, inline disclosures and app-owned menus are outside the shared repair unless they use the shared engine. The tests do not claim signed production coverage for every role, module and standalone application. |

Use real browser hit-testing for regression checks rather than relying on a
large z-index or a visually open but unclickable menu.
