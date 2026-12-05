# CP-CRM-DROPDOWN-02A — Unified Multi-Instance Dropdown Positioning and Lifecycle

## Objective

Replace fragmented, single-active dropdown behavior with a shared viewport-aware lifecycle while preserving the existing application DOM, delegated actions, forms, routes, data contracts and workspace behavior.

This is a frontend-only implementation. It introduces no database migrations, API changes, membership changes, role changes or authorization policy changes.

## Architecture

### 1. Document-scoped lifecycle manager

frontend/dropdown-manager.js maintains independent trigger/menu registrations for each document.

- Multiple open menus are supported concurrently.
- A trigger is registered while its menu is closed so another menu opening is not mistaken for an outside click.
- One shared pointerdown, focusin and keydown listener set is installed only while at least one menu is open.
- Pointer interaction inside any registered trigger or open surface preserves all other menus.
- An outside pointer or focus interaction closes all open menus.
- Escape closes the focused menu, or the most recently opened menu if focus is not inside one.
- Escape restores focus to the dismissed trigger before unregistering it, so the document-level focus listener does not misclassify focus restoration as an outside interaction or dismiss sibling menus.
- Closing a parent closes nested child menus first.
- Duplicate trigger/menu registrations are not added.
- Trigger registrations and event listeners are released during teardown.

### 2. Shared foreground positioning

frontend/foreground-overlay.js uses the browser Popover API and the existing same-origin apsyntra-styles.bundle.css stylesheet.

The shared placement calculation:

- Measures the actual trigger and menu rectangles.
- Chooses the side with sufficient available space.
- Flips upward when the lower viewport space is insufficient.
- Shifts horizontally to remain inside the viewport.
- Constrains the menu to the available height.
- Repositions on scroll, resize, visual viewport changes and element resize.
- Removes its CSSOM rule, observers and listeners when closed.

The menu stays in its original DOM ancestry. Existing delegated action and form handlers are not reparented or replaced. Positioning uses the existing stylesheet through the approved CSSOM path; it does not add inline style attributes or weaken the Content Security Policy.

### 3. Progressive component integration

frontend/dropdown-experience.js integrates native disclosure menus and explicit popover targets, including dynamically inserted components.

The `.frt-ref-more` Fund Tracker action menu is deliberately excluded from the generic disclosure installer. `action-menu-experience.js` is its sole lifecycle owner because that module also supplies its menu semantics, keyboard behavior and delegated action integration.

### 4. Corrective lifecycle and fallback contract

- A trigger or menu may belong to only one open lifecycle registration. Conflicting registrations are rejected and never receive another controller's cleanup callback.
- Each component handles a rejected registration by retaining its existing fallback or closing the unowned surface.
- All top-layer surfaces use measured same-origin CSSOM positioning as the primary path. Search does not attempt an anchor-only top-layer path.
- TradeLink's legacy anchor-based action menu is the only explicitly permitted anchor fallback; it remains hidden until its measured geometry is fully within the viewport and directly adjacent to the trigger (at most 16px above or below, without overlap).
- When neither measured CSSOM nor the guarded TradeLink fallback is available, selects, action menus and search suggestions return to their existing Floating UI positioning; native disclosure controls retain their native fallback.
- The optional `showPopover({source})` argument may fail independently. A no-argument Popover API call is attempted only after the measured CSSOM rule has been installed.
- Select menus retain their established 7px trigger gap and 9px viewport padding.

The shared lifecycle is used by:

- Recursive sidebar section actions, parent movement and board movement.
- Board toolbar Person/Filter/Sort/Hide Columns/Group controls.
- Board, group, card and column action menus.
- Fund Tracker request action menus, owned exclusively by action-menu-experience.js to avoid duplicate lifecycle controllers.
- FuelTrans date-range dropdown.
- Teams menus.
- TimeTracker log filter menu.
- TradeLink document action menus.
- Account menu.
- Enhanced HTML select controls.
- Search suggestion controls.

Dialog, drawer, tooltip, native date/time picker, native color picker and accordion interactions remain separate because they do not have dropdown-menu behavior.

### 5. Canonical browser module identity

Every first-party import of `dropdown-manager.js` and `foreground-overlay.js` uses the same cache identity:

`?v=cp-crm-dropdown-02a2-20261205`

The dropdown entrypoints, account-menu integration, TradeLink integration, toolbar adapter and browser acceptance harness use the same release identity. This is required because browser ES modules are keyed by their resolved URL, including the query string; different cache keys can instantiate separate document-scoped managers and split registrations across independent registries.

Any future cache-key change must update the complete import graph and its regression assertions together.

## Component changes

| File | Change |
|---|---|
| frontend/dropdown-manager.js | New shared registry and multi-instance dismissal lifecycle |
| frontend/dropdown-experience.js | New dynamic disclosure and popover-target integration |
| frontend/foreground-overlay.js | Shared measured viewport placement and manager registration |
| frontend/select-experience.js | Remove the single-active-select lock; register each trigger and fallback surface |
| frontend/action-menu-experience.js | Remove the single-open-action-menu lock; register board, group, card, column and Fund Tracker menus |
| frontend/search-experience.js | Remove the single-active-search lock; preserve suggestions when focus moves into another registered dropdown |
| frontend/board/presentation/toolbar-popovers.js | Delegate toolbar positioning and lifecycle to the shared disclosure helper |
| frontend/teams/teams-controller.js | Remove competing outside-click dismissal and inline coordinate positioning |
| frontend/shell-navigation.js | Give each account trigger an independent menu and complete listener cleanup |
| frontend/tradelink-draft-workspace.js | Change document actions to manual popovers controlled by the shared lifecycle |
| frontend/app.js | Start the shared dropdown integration before component enhancement |
| frontend/board-navigation-sections.css | Retain the dedicated nested-sidebar style owner |
| frontend/monday-inspired-ui.css | Remove superseded duplicate nested-sidebar rules |
| frontend/foreground-overlay.css | Add common scrollable foreground menu surface styling |
| frontend/apsyntra-styles.bundle.css | Regenerate the production stylesheet bundle |
| index.html | Refresh frontend cache keys |
| scripts/priority5-style-browser.mjs | Extend real Chromium acceptance to concurrent menus and viewport collision |
| scripts/pages-smoke.mjs | Allow the new modules in the isolated hosted-page smoke fixture |
| frontend/tests/dropdown-manager.test.mjs | Test concurrent, nested, outside-click and Escape behavior |
| frontend/tests/dropdown-experience.test.mjs | Test application-wide integration and no-training constraints |
| Component regression tests | Update exclusive-menu expectations to independent-menu behavior |
| .github/workflows/cp-crm-dropdown-02a.yml | Add targeted syntax and regression checks |

## Dismissal and keyboard contract

| Interaction | Expected behavior |
|---|---|
| Open a second dropdown | First remains open |
| Interact inside any open menu | Other open menus remain open |
| Click outside all menus and triggers | All open menus close |
| Escape inside a menu | Only the focused menu closes |
| Escape with no menu focus | Most recently opened menu closes |
| Close a parent menu | Its nested child menus close |
| Select an action | Only the owning menu closes |
| Remove a trigger or menu | Its controller and registrations are cleaned up |

## Acceptance matrix

- [ ] One menu instance per trigger; duplicate registration is rejected without exposing the existing owner's cleanup handle.
- [ ] Each dropdown has one lifecycle owner, including Fund Tracker request menus.
- [ ] All dropdown integrations resolve the same canonical dropdown-manager and foreground-overlay module instances.
- [ ] Multiple independent dropdowns remain open simultaneously.
- [ ] Nested parent/child menu closure is deterministic.
- [ ] Menus flip upward when lower viewport space is insufficient.
- [ ] Select menus preserve the established 7px trigger gap.
- [ ] Menus shift horizontally at viewport boundaries.
- [ ] Search returns to its existing Floating UI positioner when measured CSSOM placement is unavailable.
- [ ] Long menus are height-constrained and scrollable.
- [ ] Sidebar overflow and ordinary stacking contexts do not clip foreground menus.
- [ ] Escape and outside-click dismissal follow the documented contract.
- [ ] No stale controllers, listeners, observers or CSSOM rules remain after close.
- [ ] Desktop, tablet, mobile and short-mobile browser fixtures pass.
- [ ] Existing action dispatch, form synchronization, keyboard navigation and focus behavior remain intact.
- [ ] Light and dark stylesheet behavior remains intact.
- [ ] The generated stylesheet bundle matches the source manifest.
- [ ] No backend, data, membership, role or authorization behavior changes.
- [ ] No gradient descent, backpropagation, training, fine-tuning, parameter updates or training dependencies are introduced.

## Verification evidence

Results are recorded after the corresponding GitHub Actions and hosted browser checks complete. Source implementation alone is not treated as production acceptance.
