# APSYNTRA application design audit
Exact repository revision: `06c5e29c96cdfef82c7d6405eb251dc456bbf1d7`. Route inventory from `frontend/workspace-application-ownership.js`, renderer map from app entry hosts. **Browser** means a disposable existing fixture with real UI markup; **Source** means architecture and stylesheet inspection only. No signed-in production acceptance or production writes.

## 18 catalog entries and the separate Grand Raffle

| Catalog entry | Renderer on its canonical path | Browser evidence in this audit |
|---|---|---|
| TimeTracker | React screen host with native fallback; some view utilities remain native | Source |
| Fund Tracker | React registry/detail/dashboard/wizard portions through SolidJS host; SolidJS and native fallback | Source |
| FuelTrack+ | React app host with existing native renderer fallback | Source |
| TradeLink | React enhancement with existing rendered HTML fallback | Source |
| Paseo de Lomboy | Native CRM dashboard; distinct React/Vite booking/admin package | Source |
| Chatroom | React module loaded through CRM host | Source |
| FuelTrans Support Portal | Lazy native DOM-rendered app | Source |
| Tool Traceability | Native DOM-rendered dashboard and management | Source |
| Toolbox Issues | Generic Boards, not separate React application | Source |
| Order Intake | Native route/shell/detail with React register enhancement and native fallback | Source |
| Employee Evaluation | Native DOM-rendered app and editor | Browser: actual employee management editor at short/tall phone, tablet and desktop, light/dark |
| Charter Navigator | Generic Boards | Source |
| APS AIMS | Generic Boards | Source |
| Material Sourcing | Native shell/form and fallback; React register enhancement | Browser: real loaded fallback register fixture at 320/390/768/834/1024/1440, light/dark |
| WorkTracer Portal | Lazy native DOM screen and controller | Browser: actual fixture at 320/390/834/1440, light/dark, lifecycle regression |
| IntraCom Portal | React native portal via CRM host | Source |
| WASS/PSTI Inventory | React/Next source compiled into CRM Shadow DOM host | Source |
| Project Leads Pre-Design Engineering | React native registry/host | Source; auxiliary fixture on unmodified combined measurement timed out, not marked as certified |
| Grand Raffle (separate linked build) | Standalone React/Vite, not a catalog entry | Source |

## Priorities and allowances

1. **Employee Evaluation short-viewport editor:** at 320/390 × 620, both themes, `.ee-modal` was 600px high with 97px internal overflow and Save/Cancel entirely below the 620px viewport (y≈648–692). Improve the native directory editor only: scroll the form content independently and keep actions visible. Gate: 320/390×560/620, 390×800, tablet/desktop, both themes; no horizontal/body scroll introduced, last field reachable, native modal focus restoration, Escape/tap cancellation leaves data unchanged, disposable Save readback matches.
2. **Material Sourcing responsive scanability (hold until performance pilot finishes):** wide comparison table goes to 3,244px at 320/390 for 282/352px scrollers; sticky Part number column takes 145px, just Part number and Created are fully visible initially. At 1440, 8/25 headers visible in fixture; comparable numbers in both themes. Retain full horizontal comparison and all existing visibility requirements. Add a compact priority read surface for small screens using only already-authorized fields, not a second fetch or new directory visibility. Verify omitted display fields remain reachable in the real table/details, sorting/filtering/export/writes unchanged, row-to-record focus works, and there is no runtime performance regression.
3. **WorkTracer:** no page overflow in tested fixtures, KPI block already wraps intentionally (86px phones, 40px tablet/desktop). Do not force sameness or add motion where the workflow is already clear. Verify actual signed administrative and ordinary task workflows before changing layout.
4. **Other operational apps:** audit actual signed role transitions in manageable batches rather than rewrite by frontend framework. Begin with primary workflows: TimeTracker Clock/Log/OT; Fund Tracker request/liquidation; TradeLink create/revision/print; Order Intake list/saved detail. Then directories, Supply/Support, Inventory/Paseo and messaging. Treat Board-backed entries as shared Board surfaces. Compare landing/loading/empty, errors, keyboard/touch and long-text states at 320/390/834/1440 in both themes. Every adoption batch needs verified native and applicable fallback behavior, existing roles/data/records unchanged, non-motion reduced-motion equivalence, no extra startup fetches, and all existing release checks.

## Design references, read only

[Impeccable](https://github.com/pbakaus/impeccable) treats operational screens as tools: familiar patterns, restraint and scanability.
[Taste](https://github.com/Leonxlnx/taste-skill) informs clear hierarchy, intentional density and product-specific detail; marketing styling is not appropriate for business forms.
[Emil Kowalski](https://github.com/emilkowalski/skills) informs short, purposeful interaction motion and avoiding decorative transitions on repeat work.

## Batch 2 — compact register and short-screen dialog

Baseline: `7089bb41e28cc34af5d15876006be637ca380822`. Disposable browser evidence, not signed production acceptance.

- Material Sourcing: both the React register and native fallback show Part number, Source type and Qty at phone widths. Show all columns restores the original authorized table; it survives filtering/re-rendering. No duplicate register or extra reads. Verified 40 role, renderer, viewport and theme combinations plus six route cases; compact view fits the 260/330px scrollers at 320/390px, and full view retains its original columns, filtering, sorting, export and item controls.
- Chatroom: the Create Group dialog stays within 320/390×420px viewports in both themes, with scrolling content and reachable actions. Eight ordinary viewport/theme cases and four short-screen cases passed; long contact names, keyboard navigation, focus, Escape and backdrop behavior remain usable. Add the browser regression to the existing pull-request-only Chatroom job; the production release matrix is unchanged.
- Project Leads: ten disposable drawer layout cases and fifteen CRM navigation destinations using two fixture roles passed. No additional change justified by that evidence.
- Focused regression: Material Sourcing 271 passed, one skipped; Chatroom 134 passed. No new runtime dependencies, data contracts, permissions or production writes.

## Batch 3 — core workflow accessibility and mobile controls

Baseline: `0ab397fbed8f8633a70c0da3619965d79efe54a2`. Actual renderers in disposable browser fixtures; signed-in production adoption is not certified.

- Fund Tracker single-request liquidation: on 320×560 the footer previously began at y1959 and on 390×620 at y1819; after the fix y453 and y523 respectively. All eight light/dark layouts contain both actions. The only remaining receipt cannot show a Remove control; keyboard removal returns focus to an available control; original financial inputs and fixture submission are unchanged. The four reconciliation values retain original stored codes, with human-readable presentation labels. Existing register, approvals, detail and wizard checks passed (including both wizard renderers); the 320×560 wizard step 3 has very little scroll-body space and remains a separate candidate.
- TimeTracker Clock and OT: real dark adapter fixture. Clock location/caption dark contrast 3.46:1 → 6.53:1, light remains 5.69:1. Populated OT Approved status 6.20:1 light/8.28:1 dark; Rejected status 4.57/9.42; rejected payable hours retain the strikethrough and reach 13.59/6.82. Pending remains unchanged at >=5.86. Eight Clock and eight OT layout/theme cases pass; existing Clock/OT behavior preserved. Log scroller stayed contained in the evaluated fixture; no Log change.
- Order Intake drawer: mobile Close target 36×36 → 44×44px, desktop stays 36×36. Forty fallback route/viewport/theme cases passed; eight keyboard closures; existing real React host browser acceptance retains original refresh and selection assertions, tests light/dark geometry and keyboard close. Operational editor modals were not verified.
- All scopes remain presentation and browser regression only. No changes to production records, permission/approval rules, runtime dependencies or release lanes.

## Batch 4 — Fund Tracker compact request wizard

Baseline `1e7a075e4c36a4a9cee56f06d09cc419ba45d6b6`. A fresh, incomplete draft at 320×560 left only 17px (bare native fallback) or 103px (React) in Step 3 for scrolling and typing. A less incomplete native draft previously measured 55px. The compact presentation gives 216px and 254px respectively in both themes, with 44px step/close/action targets, one-line step labels, all three actions and scrollable missing-field links. The existing native styled and React fixture suites preserve the original functional assertions and now cover 120 viewport/theme/step combinations plus four fresh touch/keyboard cases. The native bare fallback remains explicitly tested; 577 focused unit tests passed. Only presentation and test fixture changes; existing form fields, calculations, permissions, draft restoration, validation and release lanes remain unchanged. No signed production adoption claim.
