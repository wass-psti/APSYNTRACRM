# APSYNTRA CRM expand-first layout rollout

## Release scope

Do not use a global white-space override. Shared multi-field CRM dialogs get a
46 rem width budget, while short and dedicated dialogs keep their existing
dimensions. Material Sourcing’s native and React register toolbars now allocate
available desktop panel width to Search before moving other controls to a second
row. Project Leads gets a 72 rem desktop drawer budget and keeps its existing
full-width compact drawer and section picker. The Fund Request wizard was
qualified separately in PR #1555. Existing form actions, colors, focus, and menu
behavior are unchanged by this batch.

## Route-by-route acceptance inventory

Use the latest workspace application registry, plus CRM shell routes and linked
standalone apps. Shared CSS coverage is not proof that a bespoke screen fits.

| Surface | First acceptance target | This batch |
| --- | --- | --- |
| Shared CRM | Boards/groups, Teams, role/assignment forms, Settings, search and notifications | Common multi-field form geometry; other shell screens pending |
| FM1 Ticketing | Queue filters, ticket form and detail | Pending |
| TimeTracker | Edit Attendance, log actions, leave and overtime forms | Shared forms inherit where applicable; own editors pending |
| Fund Tracker | New/Edit Fund Request, release and liquidation forms, voucher details | Request wizard in #1555; remaining own screens pending |
| FuelTrack+ | Request editor, approval actions and filter bar | Pending |
| TradeLink | Document actions, editor toolbar, lines and approval dialogs | Pending |
| Paseo de Lomboy | Schedule/booking and administration | Pending |
| TalkBox | Issue editing and assignment forms, issue details | Shared form sizing where applicable; own views pending |
| Chatroom | Conversation, attachment and member dialogs | Pending |
| FuelTrans | Queue, filters, ticket form, administration | Pending |
| Tool Traceability | Tool actions, checkout and return dialogs | Pending |
| Toolbox Issues | Board issue editors | Shared form sizing where applicable; route-specific acceptance pending |
| Order Intake | PO editor, lifecycle dialogs and table controls | Dedicated PO editor retained as a control; pending |
| Employee Evaluation | Directory filters, evaluation editor and reviews | Pending |
| Charter Navigator | Board forms, registry and details | Shared form sizing where applicable; route-specific acceptance pending |
| APS AIMS | Board forms, registry and details | Shared form sizing where applicable; route-specific acceptance pending |
| Material Sourcing | Register toolbar, Add Material, request hub and procurement | Register toolbar; own forms and other views pending |
| WorkTracer Portal | Task editor, assignment filters and reports | Pending |
| IntraCom | Inbox, composer, details and filters | Pending |
| WASS/PSTI Inventory | Item forms, stock tables, filters and dialogs | Pending |
| Project Leads | Lead drawer, registry, BOQ, RFQ and handover | Lead drawer geometry; other views pending |
| Grand Raffle (linked) | Committee controls, participant/prize forms and projector view | Pending |

## Completion criteria

For each applicable screen and role, verify usable Chrome layouts at 320,
390, 768, 834, 1024 and 1440 px in both themes, varying sidebar width when the
application is inside the CRM. Verify real controls with longer labels,
keyboard operation, table-local rather than page-wide scroll, readable long
content, and overlays above their containers. If a screen already meets the
standard, record a verified pass without changing it. Use disposable records
for writes and signed production smoke checks for navigation and geometry.
Do not mark the rollout complete until the complete inventory has evidence.
