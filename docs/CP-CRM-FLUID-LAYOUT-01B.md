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

An evidence entry applies only to the named surface. Fixtures use disposable
records or a simulated signed adapter; they do not establish signed production
acceptance. “On main” also does not establish the active deployment.

| Surface | Fixture or implementation evidence | Still to verify |
| --- | --- | --- |
| Shared CRM | Shared multi-field forms (#1557); Boards catalog search/reset and centered controls, nested board navigation, Teams, and role/workspace fixtures | Settings signed route and Global Search drawer checked at desktop, tablet and phone widths; notification drawer scrollbar clipping fixed and signed geometry prototype tested; final hosted app-owned dialogs, sidebar widths and keyboard checks remain |
| FM1 Ticketing | Native fixture covered queue filters and paging, incident form, detail and responsive/axe checks | Representative signed layouts |
| TimeTracker | Edit Attendance individual/bulk, File Overtime, and Leave Manager File/Approve/Reject/Adjust dialog fixtures | Signed role-specific log, leave and overtime layouts |
| Fund Tracker | New Fund Request wizard (#1555, hosted asset verified); Submit Liquidation add/remove receipt fixture; voucher toolbar layout passed focused browser checks (#1567); full PDF gate handled by CI | Signed edit/release/liquidation/voucher geometry; no submission of real records |
| FuelTrack+ | Seven-section React fixture including compact request steps (#1564, on main) | Exact hosted assets and signed request, approval and filter layouts |
| TradeLink | Actions menu at four widths in both themes; six editor types, constrained shell and quotation approvals in React fixture | Signed editor, approval and registry geometry |
| Paseo de Lomboy | Disposable native schedule/booking/admin browser contract | Signed compact booking and admin screens |
| TalkBox | Disposable desktop/tablet/phone meeting entry, issue rows and detail drawer sections | Signed issue editing and assignment layouts |
| Chatroom | Wider participant pickers (#1559, hosted asset verified); fixture at 1440/834/390 px | Signed picker and conversation/attachment dialogs at compact widths |
| FuelTrans | Signed Create Ticket reproduced a wrapped Client & Location label at 390 and 320 px. The candidate keeps complete step buttons together; disposable Chromium verifies all three stages at six widths in both themes. | Signed ticket creation layout after deploy; signed queue, filters, ticket and admin layouts |
| Tool Traceability | Review Request, Request Details and Add Personnel dialogs at six widths in both themes | Signed request and checkout/return action layouts |
| Toolbox Issues | Actual board renderer fixture: toolbar within viewport and table-local scrolling at phone widths | Signed issue editor/details |
| Order Intake | React dashboard and registry in both themes, dedicated editor retained as a control | Signed PO editor, actions and lifecycle dialogs |
| Employee Evaluation | Native fixture: staff/leadership assessments, supervisor, directory, configuration and mobile/theme coverage | Signed equivalent screens and download actions |
| Charter Navigator | Actual board renderer fixture: toolbar and table-local scrolling | Signed registry, editor and detail |
| APS AIMS | Actual board renderer fixture: toolbar and table-local scrolling | Signed registry, editor and detail |
| Material Sourcing | Wider native and React register toolbar (#1557, hosted asset verified); expandable Search tested | Signed Add Material, request hub and procurement layouts |
| WorkTracer Portal | Disposable task and team fixtures | Signed task editor, filters and reports |
| IntraCom | Responsive navigation (#1563, on main); native portal fixture | Exact hosted assets and signed inbox, composer, detail and filters |
| WASS/PSTI Inventory | Packaged host fixture: item and reference flows, responsive/theme parity | Signed stock tables, dialogs and filters |
| Project Leads | Wider drawer (#1557, hosted asset verified); browser registry, drawer, sidebar and engineering lifecycle | Signed lead detail, BOQ, RFQ and handover layouts |
| Grand Raffle (linked) | Reset-control fit and disposable draw/export/reset/recovery (#1563, on main) | Exact hosted assets; compact committee/prize and projector geometry |

## Compact Project Leads drawer

The signed New Lead drawer exposed a 15 px left crop with a classic scrollbar
at 834, 768, 390 and 320 px. A viewport-width unit included the scrollbar
even though the fixed drawer was anchored to the usable viewport. The compact
drawer now uses the containing width; desktop sizing and the section picker
are unchanged. The regression suite checks both themes and the real drawer
with a classic scrollbar. Hosted acceptance remains separate.

## Completion criteria

For each applicable screen and role, verify usable Chrome layouts at 320,
390, 768, 834, 1024 and 1440 px in both themes, varying sidebar width when the
application is inside the CRM. Verify real controls with longer labels,
keyboard operation, 200% zoom, table-local rather than page-wide scroll, readable long
content, and overlays above their containers. If a screen already meets the
standard, record a verified pass without changing it. Use disposable records
for writes and signed production smoke checks for navigation and geometry.
Do not mark the rollout complete until the complete inventory has evidence.
