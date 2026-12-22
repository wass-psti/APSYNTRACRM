# APSYNTRA CRM button consistency: peer-group cutover

This pass covers shared CRM controls and selected native application groups, not every state or role across the workspace. It fixes a visible issue in Notifications: the grid gave its three choices .8, 1 and 1.6 shares. Equal tracks preserve choice hierarchy, labels, counts and keyboard behavior. At 320 px each tab is now 94 × 44 CSS px; at 390 px each is approximately 117.33 × 44 px.

## Standards

- Equal-weight segmented choices use equal-width tracks, a common height, padding, font size/weight and centered content. Wrapping the label is better than clipping it.
- Peer header, filter and confirmation actions use a 40 px minimum height, 44 px on coarse pointers or narrow screens, 12 px horizontal padding and 13 px semibold text where adopted. Text buttons can remain content-width when they perform different actions. Existing 44 px controls stay touch-friendly.
- Icon-only header actions use square targets, not text padding. Compact table-row controls, toggle switches, trigger-only dropdowns, list rows, embedded editors and full-width cards retain their distinct variants.
- No blanket preflight or universal button selector. Adopting the standard is explicit by group; routes, copy, data and authorization remain owned by each app.

## Catalog and coverage

The 18 primary applications below come from WORK_MANAGEMENT_APPLICATIONS. Grand Raffle is a separate integrated entry. The source inventory was created with `git grep -IlE '<button[[:space:]>]|<Button[[:space:]>]' -- 'frontend/**' 'packages/**'`, excluding generated, vendor and test assets; this surfaced 188 candidate files. The complementary `scripts/cp-crm-ui-components-01a-inventory.mjs` indexes source patterns including menu, choice and role-based controls. Dynamic buttons may not be captured by a literal search, and source inventory is not equivalent to a signed runtime audit.

| Surface | Runtime/browser scope in this work | Unverified scope |
|---|---|---|
| Shared CRM shell | Notifications peer tabs; Overview Grid/List; Boards status; verified with real renderers in disposable Chromium. Shared markup is reused across apps, not independently signed in to each app. | Sidebar navigation/data-specific menus and shared modal role variants; mobile Safari. |
| Teams | Header icon pair checked. Team detail tab rules scoped. | Team, inherited-role and admin-only modals/popovers and detail tabs. |
| TimeTracker | Log date, clear and filter baseline alignment checked. | Clock, overtime, leave, reports, settings, signed GPS, all drawers/menus. |
| Fund Tracker | Finance tracker filter pair and request-detail approvals checked. | Request form, additional approval states, liquidation, attachments, accounting and role variants. |
| FuelTrack+ | Requests filter actions checked. | LightFuels, receipts, registration, dialogs and app-specific role variants. |
| TradeLink | Real React date-bar presets and Apply/Clear routing plus the action toolbar in all six editors checked. | Editor body actions, record menus, finance/approval controls and all dropdown variants. |
| Paseo de Lomboy | Source candidates only. | Booking, courts, schedule, calendar, user profiles and management. |
| Chatroom | Source candidates only. | Threads, composer, calls, attachment controls and management menus. |
| FuelTrans Support Portal | Source candidates only. | Ticket queues, details, create/update, claims and reports. |
| Tool Traceability | Header actions and request-confirmation footer checked. | Catalog, drawer menus, role-gated management and action panels. |
| Toolbox Issues | Source candidates only. | Ticket entry, disposition, audit panels, history and role settings. |
| Order Intake | All Orders filter Apply/Reset checked. | Detail actions, receiving, dashboard, workflow/export and modals. |
| Employee Evaluation | Header actions checked. | Management-only actions, evaluation editor, reporting and dialogs. |
| Charter Navigator | Source candidates only. | Route-level actions and any editor/dialog variants. |
| APS AIMS | Source candidates only. | Native screens and role-specific controls. |
| Material Sourcing | Register toolbar checked. | Editor, saved links, requester/admin action variants and dialogs. |
| WorkTracer Portal | Date and Group by segmented choices in Task Traceability checked. | New task, inline record actions, setup and insight routes. |
| IntraCom Portal | Source candidates only. | Confirmation/composer, inbox/news/navigation, roles and attachments. |
| WASS/PSTI Inventory | Source candidates only (own build). | Actual mounted inventory forms, tables, settings and dialogs. |
| Project Leads Pre-Design Engineering | Source candidates only. | Lead details, assignments, forms, workload and menus. |
| Grand Raffle | Separate app; source candidates only. | Participants, reveal/draw controls, modal and mobile layouts. |

No production data was used. Retired TalkBox source is not an integrated-runtime coverage claim. Follow-up priority is the actual app-specific action menus, signed roles and edit/confirmation dialogs in TradeLink, Fund Tracker, TimeTracker and FuelTrack+, then the remaining native apps and the separate Inventory/Paseo builds.

## Reproduce

Regenerate the deterministic stylesheet and the TradeLink React host using the existing scripts. Run `scripts/cp-crm-notification-center-browser.mjs`, `scripts/cp-shell-02-dashboard-splash-browser.mjs`, and `scripts/crm-button-alignment-browser.mjs` using Playwright Chromium. The case matrices cover widths of 320, 390, 768/834 and 1440 CSS px under light and dark themes.

Fund Tracker’s React and modular approval cards now reuse the existing primary action treatment, as the fallback already did. The browser compares approval geometry in the React detail and all nine WAO/WASS/PSTI fallback layouts; approvals are not submitted.

## Management-dialog follow-up

Measure comparable actions, not deliberately different visual roles. The remaining follow-up uses:

- Teams controller confirmation footer: 32 width/theme cases, including real create entry and existing longer management labels. Match 40px desktop / 44px mobile, 13px type, semibold text and 12px inline padding. Mobile peers share equal grid tracks; destructive commands retain their style and are not submitted. A genuine signed run additionally found that blurring an empty required field on pointerdown inserted inline feedback and moved the Cancel button before pointerup; the scoped primary-pointerdown handler keeps the action target stable until its normal click. The actual shared enhancer reproduces the failure before the fix; afterward pointer Cancel, empty required Submit, and keyboard Cancel pass without mutation.
- Fund Tracker's body-mounted review dialogs: archive, delete, and permanent removal across desktop/tablet/phone and light/dark. Explicitly scope the shared dimensions to the review content; app-shell-only selectors cannot reach these dialogs.
- Paseo management reservation cards: equalize auto row heights at narrow widths so the complete "Cancel booking (no automatic refund)" label does not create an isolated taller control. The signed-in renderer's deterministic response fixture is not a genuine signed production session. Paseo has one existing application palette; light/dark preferences do not imply separate palettes.
- WASS/PSTI Inventory: no peer mismatch reproduced in the mounted renderer's responsive and populated domain fixture groups. The genuine disposable test compares admitted administrator/ordinary member roles and signed wrong-workspace denial on the exact registered Inventory sequence. The frozen replay predates the separate December 11 unified access gate; its existing 03B contract workflow remains required, and the genuine disabled-entry scenario is only exercised when that exact migration is installed. No new authority model is introduced.
- Employee Evaluation: seven existing modal-state samples, four viewport widths and two themes, with unchanged equal action heights/typography and no horizontal clipping in the isolated real-renderer fixture. No UI code change justified.

The opt-in signed management UI workflow runs the genuine Teams and Inventory browser probes against the existing runner-local M45 replay only. The repository remains public; the existing production release workflow is unchanged. Do not interpret disposable browser coverage as signed acceptance of every production role.
