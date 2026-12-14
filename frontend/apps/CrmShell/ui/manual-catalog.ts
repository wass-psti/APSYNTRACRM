/** Source-reviewed help articles. No business data or permissions are changed. */
export type ManualApplication = { id: string; label: string; href: string; sections?: string[] };
export type ManualArticle = {
  id: string;
  applicationId: string;
  module: string;
  title: string;
  summary: string;
  prerequisites: string;
  steps: string[];
  outcome: string;
  troubleshooting: string;
  evidence: string;
  navigationOnly?: boolean;
  href?: string;
};

const articles: ManualArticle[] = [
  {
    id: "platform-navigation", applicationId: "platform", module: "Getting started",
    title: "Find an application in your workspace",
    summary: "Use the workspace switcher, application list and sidebar search to locate available applications.",
    prerequisites: "An active signed-in workspace session.",
    steps: ["Select your workspace using the workspace switcher.", "Open Applications in the sidebar.", "Use Search apps and boards to locate the application by name.", "Open the matching application and select an available section."],
    outcome: "The selected application opens within the current workspace.",
    troubleshooting: "If an application is not listed, confirm the workspace and existing access with your administrator. The manual does not grant access.",
    evidence: "frontend/workspace-application-routing.js; frontend/shell-navigation.js",
  },
  {
    id: "materials-filter", applicationId: "materials", module: "Material register",
    title: "Find and review materials",
    summary: "Search the register, filter by source or overdue status, and review sourcing and pricing fields.",
    prerequisites: "Open Material Sourcing in a workspace where it is available.",
    steps: ["Select All items.", "Enter a part number or other search term in Search materials.", "Choose All sources, Local, Import or Unspecified as needed.", "Enable Overdue only to narrow the register, or clear it to return to the broader list.", "Scroll horizontally to review the available commercial and delivery columns."],
    outcome: "The register displays the matching materials and the loaded-item count.",
    troubleshooting: "Clear the search and source filters if expected items are missing. Refresh if the register is stale. A live pricing preview is not a saved pricing record.",
    evidence: "Production Material Sourcing read-only interface, 2026-12-14; frontend/material-sourcing-route.js",
  },
  {
    id: "materials-export", applicationId: "materials", module: "Material register",
    title: "Export the loaded material register",
    summary: "Export the available public fields to CSV without exporting commercial values.",
    prerequisites: "The Material Sourcing register is loaded.",
    steps: ["Open All items.", "Review the loaded-item count and current register filters.", "Choose Export CSV.", "Open the downloaded file and check the exported fields."],
    outcome: "A CSV of loaded public fields is requested; commercial values are excluded.",
    troubleshooting: "If the export is empty, check that material rows are loaded. Do not assume the CSV includes buying prices or other commercial values.",
    evidence: "Production Material Sourcing read-only interface, 2026-12-14 (export control and scope observed; download not exercised)",
  },
  {
    id: "fund-existing-manual", applicationId: "frt", module: "Existing manual",
    title: "Open the Fund Tracker User Manual",
    summary: "Use the existing Fund Tracker guide instead of duplicating financial workflow instructions.",
    prerequisites: "Fund Tracker is available in your workspace.",
    steps: ["Open Fund Tracker.", "Select User Manual in its application navigation."],
    outcome: "The existing application-specific manual opens.",
    troubleshooting: "If the section is not available, return to the application and wait for its signed navigation to load.",
    evidence: "frontend/apps/FundTracker/fund-tracker-application.js",
    href: "#/fund-tracker?view=manual",
  },
  {
    id: "trade-existing-manual", applicationId: "tradelink", module: "Existing manual",
    title: "Open the TradeLink User Manual",
    summary: "Find the existing guidance for document lifecycle, reviews, creation and numbering, dates, quotations, PDF and analytics.",
    prerequisites: "TradeLink is available in your workspace.",
    steps: ["Open TradeLink.", "Select User Manual in its application navigation.", "Use the topic index or search to find the relevant guidance."],
    outcome: "The dedicated TradeLink manual displays the selected guidance.",
    troubleshooting: "If the manual does not open, return to TradeLink and select User Manual again.",
    evidence: "frontend/apps/TradeLink/tradelink-application-route.js; docs/CP-TL-USER-MANUAL-UI-01.md",
    href: "#/tradelink/manual",
  },
  {
    id: "evaluation-manual-topics", applicationId: "evaluation", module: "Existing manual",
    title: "Understand Employee Evaluation guidance",
    summary: "The existing Employee Evaluation guide covers role-specific evaluation, supervisor and management views, periods, reports and support.",
    prerequisites: "Employee Evaluation is available; available controls depend on the current role and evaluation period.",
    steps: ["Open Employee Evaluation.", "Use the application's existing manual when available.", "Choose the section appropriate to your role and the currently configured evaluation period."],
    outcome: "Users can consult the existing guide rather than assume unactivated scoring catalogs are available.",
    troubleshooting: "Confirm the active evaluation period, existing enrollment and assigned role. Use the live application as the authority for available criteria.",
    evidence: "frontend/apps/EmployeeEvaluation/pages/manual.js",
  },

  {
    id: "timetracker-manual-attendance", applicationId: "timetracker", module: "Attendance",
    title: "Record a manual attendance entry",
    summary: "Use the existing manual attendance editor for a documented current-day clock-in or a completed historical attendance correction.",
    prerequisites: "The existing manual attendance action must be available to your current TimeTracker role, and the selected employee must appear in the active roster.",
    steps: [
      "Open TimeTracker and navigate to the existing manual attendance editor.",
      "Select the employee and the Philippine attendance date. Future dates are not accepted.",
      "Enter the actual clock-in time and select the work location.",
      "For today, use an active entry when the employee has not finished the shift. For a past date, record a completed entry.",
      "For a completed entry, use the standard nine credited hours (the unpaid lunch period is excluded) or enter the actual clock-out date and time.",
      "Enter the reason. If the location is Offsite (Home), also provide the required work note.",
      "Review the entry and submit it through the existing manual attendance workflow."
    ],
    outcome: "The existing employee-owned attendance record is created through the signed workflow with the submitting actor and audit evidence retained. GPS is not fabricated.",
    troubleshooting: "If the employee is missing, confirm active roster membership. If a date or clock-out is rejected, check the Philippine date, future-time rule and shift duration. An active entry is for today; historical entries are completed.",
    evidence: "docs/CP-TT-MANUAL-ATTENDANCE-01.md; frontend/apps/TimeTracker/time-tracker-manual-attendance.js; frontend/apps/TimeTracker/time-tracker-manual-attendance-ui.js"
  },
  {
    id: "timetracker-manual-overtime", applicationId: "timetracker", module: "Overtime",
    title: "Submit a manual overtime record",
    summary: "The existing Manual OT workflow records a historical overtime interval for review; submission does not approve the request.",
    prerequisites: "A System Admin session with the existing manual OT action available.",
    steps: [
      "Open TimeTracker and select OT.",
      "Open Manual OT Submission.",
      "Select the employee and enter the Philippine work date, start time and end time.",
      "Enter a reason between 10 and 500 characters.",
      "Check that the interval is between 30 and 360 minutes and that the selected date is in the past, or today with an elapsed end time.",
      "Submit the request and check its recorded status in the existing OT view."
    ],
    outcome: "The manual overtime request enters Submitted for the existing decision workflow. It is not auto-approved.",
    troubleshooting: "If the interval is rejected, check its duration, date, end time and duplicate status. A rejected interval may be resubmitted under the existing rules.",
    evidence: "docs/CP-TT-MANUAL-OT-01.md"
  },
  {
    id: "frt-find-requests", applicationId: "frt", module: "Fund Tracker",
    title: "Find and filter a fund request",
    summary: "Use the existing Fund Tracker register filters and bookmarkable route state to return to a request list.",
    prerequisites: "Fund Tracker is available and its existing signed request snapshot has loaded.",
    steps: [
      "Open Fund Tracker and select Tracker.",
      "Choose the company context used by the request.",
      "Enter a search term or set the existing status and filing filters.",
      "Set the needed-date range when required and move through the available register pages.",
      "Open a request to review its existing detail, activity, voucher or liquidation information.",
      "Use the existing User Manual section for the full financial workflow guidance."
    ],
    outcome: "The register shows the matching request projection and preserves the selected company and list context in the application route.",
    troubleshooting: "If the request is not present, clear filters and verify the selected company. The register is bounded by the existing signed response; pagination does not retrieve records outside that response.",
    evidence: "docs/CP-FT-NAV-01A-ROUTE-AWARE-NAVIGATION.md; frontend/apps/FundTracker/fund-tracker-application.js"
  },
  {
    id: "fueltrack-submit-request", applicationId: "fueltrack", module: "Fuel requests",
    title: "Prepare a new FuelTrack+ request",
    summary: "The request composer supports vehicle fuel and container refill requests using the existing signed submission service.",
    prerequisites: "FuelTrack+ is available. The request must show that its signed submission service is connected before it can be saved.",
    steps: [
      "Open FuelTrack+ and select New Fuel Request.",
      "Choose Vehicle Fuel or Container Refill.",
      "For a vehicle request, complete the available plate number, vehicle owner, odometer, origin, destination, distance and purpose fields.",
      "For a container request, enter the number of containers, responsible person and purpose.",
      "Review the request summary and the displayed next steps.",
      "Select Submit for Approval when the signed service is available.",
      "Open All Requests to review the recorded request."
    ],
    outcome: "A successfully submitted request enters the existing approval workflow. The request composer does not itself approve the request.",
    troubleshooting: "If the form says the signed FuelTrack connection is unavailable, use its retry control and wait for a verified connection. Do not assume an unavailable or disabled submission was saved.",
    evidence: "frontend/apps/FuelTrack/ui/components/FuelTrackNewRequest.tsx; frontend/apps/FuelTrack/ui/components/FuelTrackRequests.tsx"
  },
  {
    id: "fueltrack-review-approvals", applicationId: "fueltrack", module: "Approvals",
    title: "Review FuelTrack+ approval requests",
    summary: "Use the existing approval queue to inspect pending requests and record an available decision.",
    prerequisites: "The signed approval data and the existing decision workflow must be available to the current session.",
    steps: [
      "Open FuelTrack+ and select Approvals.",
      "Refresh the queue if you need the latest signed snapshot.",
      "Review the request details and purpose before deciding.",
      "Select Approve request to approve, or enter a rejection reason and select Reject request.",
      "Wait for the decision result before navigating away."
    ],
    outcome: "The existing signed decision workflow records the selected decision and the queue refreshes from its authoritative source.",
    troubleshooting: "If the queue says data unavailable or review actions are unavailable, no decision was attempted. Retry the existing connection and reopen the queue.",
    evidence: "frontend/apps/FuelTrack/ui/components/FuelTrackApprovals.tsx"
  },
  {
    id: "tradelink-open-manual", applicationId: "tradelink", module: "Existing manual",
    title: "Use the TradeLink User Manual",
    summary: "TradeLink retains its dedicated manual with lifecycle, reviews, creation and numbering, dates, quotation status, print/PDF and analytics/receivables topics.",
    prerequisites: "TradeLink is available in your workspace.",
    steps: [
      "Open TradeLink.",
      "Select User Manual in the application navigation.",
      "Choose one of the seven topics from the topic index or search the manual.",
      "Use the quick-start instructions when beginning a new document workflow."
    ],
    outcome: "The dedicated TradeLink manual opens at its canonical #/tradelink/manual route.",
    troubleshooting: "If the manual does not open, return to TradeLink and select User Manual again. Existing document routes and workflow behavior are unchanged.",
    evidence: "docs/CP-TL-USER-MANUAL-UI-01.md; frontend/apps/TradeLink/tradelink-application-route.js",
    href: "#/tradelink/manual"
  },
  {
    id: "paseo-booking", applicationId: "paseo-de-lomboy", module: "Court booking",
    title: "Choose and review a court booking",
    summary: "The booking flow collects a court, date, duration, start time and customer details before showing the booking review.",
    prerequisites: "Paseo de Lomboy is available and the booking service can confirm the selected court and time.",
    steps: [
      "Open Courts and choose the court you want to use.",
      "Open the booking page and select the court, date, duration and an available start time.",
      "Continue to customer details and complete the required guest information.",
      "Review the court, schedule and customer information before continuing.",
      "If the configured guest submission service is available, follow the QR payment page and its payment-proof requirements.",
      "If the page reports Payment setup required or says no payment request has been issued, stop. No payment has been processed; do not transfer funds.",
      "Use the reservation status or receipt page only when an actual reservation identifier or receipt is provided."
    ],
    outcome: "The booking selection and customer details are reviewed before any configured reservation/payment submission. A sample selection is not a reservation.",
    troubleshooting: "If availability cannot be confirmed, retry the server availability check. If payment or guest submission is unavailable, do not treat the selection as confirmed or paid.",
    evidence: "frontend/apps/Paseo/source/src/app/router.tsx; frontend/apps/Paseo/source/src/pages/BookingPage.tsx; frontend/apps/Paseo/source/src/pages/BookingReviewPage.tsx; frontend/apps/Paseo/source/src/pages/PaymentPage.tsx; frontend/apps/Paseo/source/src/pages/GuestQrPaymentPage.tsx"
  },
  {
    id: "chatroom-direct-conversation", applicationId: "chatroom", module: "Chats and contacts",
    title: "Start a direct Chatroom conversation",
    summary: "Chatroom uses the existing CRM personnel directory and persistent messaging service for direct conversations.",
    prerequisites: "Chatroom is available and the current session can load its existing personnel directory.",
    steps: [
      "Open Chatroom and select Contacts.",
      "Search for the person in the existing directory.",
      "Open the contact to start or return to the direct conversation.",
      "Select Chats to view the conversation list. Use All, Unread or @ Mentions to narrow the list.",
      "Enter a message and send it using the conversation composer.",
      "Open the conversation again to review its message history and read/delivery state."
    ],
    outcome: "The existing direct conversation is opened or created and messages are persisted through the Chatroom messaging service.",
    troubleshooting: "If the directory or conversation list is unavailable, refresh Chatroom and retry. A missing directory entry is not a reason to create a duplicate employee record.",
    evidence: "frontend/apps/Chatroom/ui/ChatroomApp.ts; frontend/apps/Chatroom/ui/directory-service.ts; frontend/apps/Chatroom/ui/messaging-service.ts"
  },
  {
    id: "chatroom-groups-and-media", applicationId: "chatroom", module: "Groups and attachments",
    title: "Manage a Chatroom group and attachments",
    summary: "The existing Chatroom UI supports group creation, member changes, mentions and media messages.",
    prerequisites: "The group or media controls must be available in the current conversation.",
    steps: [
      "Open Chats and choose the group conversation, or use the new group conversation action.",
      "Use Conversation details to review the group and its current members.",
      "Use the existing member controls to add or remove participants.",
      "Use the message composer to mention a participant when needed.",
      "Use the media composer to attach a supported file or image, review the preview and send it.",
      "Open an attachment preview from the conversation when you need to inspect the shared item."
    ],
    outcome: "The existing group, membership, mention and media services handle the requested conversation operation.",
    troubleshooting: "If an attachment preview is unavailable, use the supported file type and the existing preview/download controls. Do not resend a message until its previous send result is known.",
    evidence: "frontend/apps/Chatroom/ui/ChatroomApp.ts; frontend/apps/Chatroom/ui/messaging-service.ts; frontend/apps/Chatroom/ui/media-ui.ts; frontend/apps/Chatroom/ui/media-service.ts"
  },
  {
    id: "tool-traceability-borrow-request", applicationId: "tools", module: "Borrow requests",
    title: "Prepare a tools and equipment borrow request",
    summary: "Build a request from the existing catalog and personnel roster, then review it before submission.",
    prerequisites: "The Tool Traceability catalog and personnel snapshot have loaded.",
    steps: [
      "Open Tool Traceability and search the Catalog or filter by Category.",
      "Select the tools and equipment needed from the catalog.",
      "Choose the request Leader and Members from the displayed personnel list.",
      "Enter the Start date and Return date.",
      "Add the Purpose when useful, then select Review Request.",
      "Check the request summary and use the existing confirmation action to submit.",
      "Use My Requests or Traceability Log to review the recorded request."
    ],
    outcome: "The request is submitted through the existing Tool Traceability repository and appears in the applicable request view.",
    troubleshooting: "If a catalog item or person is missing, refresh the existing snapshot. If Review Request remains disabled, complete the required tool, personnel and date selections.",
    evidence: "frontend/apps/ToolTraceability/dashboard.js; frontend/apps/ToolTraceability/model.js; frontend/apps/ToolTraceability/repository.js"
  },
  {
    id: "order-intake-find-orders", applicationId: "orders", module: "Orders",
    title: "Find and filter an Order Intake record",
    summary: "Order Intake provides Dashboard, Workflow, Search, All Orders and Archived views with bookmarkable filter state.",
    prerequisites: "Order Intake is available and its existing order projection has loaded.",
    steps: [
      "Open Order Intake and select Search or All Orders.",
      "Enter a search term or use the available status, year, date, company, industry, currency and manager filters.",
      "Use amount bounds or sorting when those controls are available in the current view.",
      "Open the matching order to review its existing record details.",
      "Select Archived when looking for an archived record."
    ],
    outcome: "The selected view displays the matching order records and preserves supported filter state in the existing route.",
    troubleshooting: "Clear restrictive filters if an expected order is missing. A record detail link must use the existing valid record ID and route.",
    evidence: "frontend/order-intake-route.js; frontend/order-intake-application.js"
  },
  {
    id: "evaluation-open-manual", applicationId: "evaluation", module: "Existing manual",
    title: "Open and download the Employee Evaluation manual",
    summary: "Employee Evaluation includes nine source-maintained help sections and an existing PDF download.",
    prerequisites: "Employee Evaluation is available in the current workspace.",
    steps: [
      "Open Employee Evaluation.",
      "Select Manual in the application header.",
      "Choose Overview, User Roles, Getting Started, Evaluations, Supervisor Guide, GM Dashboard, HR/Admin, Settings or FAQ & Support.",
      "Select Download PDF to generate the existing manual document.",
      "Select Close to return to the application."
    ],
    outcome: "The existing role-aware Employee Evaluation guide is displayed or downloaded.",
    troubleshooting: "Use the current approved evaluation period and activated criteria. The manual explicitly identifies replacement catalogs that are still awaiting activation.",
    evidence: "frontend/apps/EmployeeEvaluation/pages/manual.js; frontend/apps/EmployeeEvaluation/pages/dashboard.js",
    href: "#/employee-evaluation"
  },
  {
    id: "worktracer-manage-tasks", applicationId: "daily-department-activity", module: "Tasks",
    title: "Find, filter and create a WorkTracer task",
    summary: "WorkTracer Portal supports task search, department and employee filters, status totals, date navigation, deadline filters and task grouping.",
    prerequisites: "WorkTracer Portal is available and the task and personnel snapshots have loaded.",
    steps: [
      "Open WorkTracer Portal and select Tasks.",
      "Choose a department from the department rail or leave the view on All departments.",
      "Search by task title or details. Use the date control to select a day or All dates.",
      "Filter by employee, category, task owner and deadline when those filters are available.",
      "Use the status totals to narrow Pending, In Progress or Completed tasks.",
      "Choose By employee or By status to change the task grouping.",
      "Select New task, complete the displayed task fields and save using the existing task workflow.",
      "Open a task's Assignment history when you need to review recorded ownership changes."
    ],
    outcome: "The task list shows the selected scope and the new or updated task appears in the existing task projection.",
    troubleshooting: "If no personnel are available, use Employee Setup to review the existing roster/department assignments. A missing task-management capability may hide owner/deadline controls; do not infer that a hidden control was saved.",
    evidence: "frontend/apps/DailyDepartmentActivity/activity-screen.js; frontend/apps/DailyDepartmentActivity/activity-controller.js; frontend/worktracer-route.js"
  },
  {
    id: "intracom-create-thread", applicationId: "intracom", module: "Discussion Feed",
    title: "Create an IntraCom discussion thread",
    summary: "The New Thread form records a title, description, department and the existing thread workflow fields.",
    prerequisites: "IntraCom Portal is available and its native discussion service has loaded.",
    steps: [
      "Open IntraCom Portal and select New Thread.",
      "Enter the thread title and description.",
      "Choose the applicable department, type and priority.",
      "Set an owner, target date and next action when applicable.",
      "Add tags or mention a participant when useful.",
      "Submit using the existing thread form and open the Discussion Feed to review the result."
    ],
    outcome: "The new discussion is written through the existing IntraCom native workflow and appears in the feed when the read projection refreshes.",
    troubleshooting: "If the form cannot submit, review the displayed validation message and retry after the existing native service is available.",
    evidence: "frontend/apps/Intracom/ui/NativePortal.js; frontend/apps/Intracom/domain.js; frontend/apps/Intracom/native-repository.js"
  },
  {
    id: "intracom-notifications", applicationId: "intracom", module: "Notification Inbox",
    title: "Review IntraCom notifications",
    summary: "The Notification Inbox separates All, Unread, Mentions, Assignments, Replies and Lifecycle notifications.",
    prerequisites: "IntraCom Portal and its existing notification service are available.",
    steps: [
      "Open IntraCom Portal and select Notification Inbox.",
      "Choose All, Unread, Mentions, Assignments, Replies or Lifecycle.",
      "Open a notification to navigate to its existing thread or related destination.",
      "Use the existing read-state control when you want to update the notification state.",
      "Return to the feed to continue the discussion."
    ],
    outcome: "The inbox displays the selected notification category and uses the existing thread deep link.",
    troubleshooting: "If a destination is unavailable, refresh IntraCom and reopen the notification. A notification deep link does not create a new thread.",
    evidence: "frontend/apps/Intracom/ui/NativePortal.js; frontend/apps/Intracom/notifications.js; frontend/apps/Intracom/ui/NativePortal.js"
  },
  {
    id: "inventory-search-items", applicationId: "inventory", module: "Inventory",
    title: "Search the WASS/PSTI Inventory register",
    summary: "The Inventory view searches the loaded SKU, item name, category or identifier and supports company and archived-item filters.",
    prerequisites: "WASS/PSTI Inventory is available and the inventory snapshot has loaded.",
    steps: [
      "Open WASS/PSTI Inventory and select Inventory.",
      "Enter an SKU, item name, category or identifier in the search field.",
      "Choose the relevant company filter.",
      "Include archived items when you need to review archived stock records.",
      "Open an item to review or edit the fields available to the current session.",
      "Use the existing CSV export when you need a copy of the current item list."
    ],
    outcome: "The register displays the loaded items matching the selected search and company filters.",
    troubleshooting: "If the register is empty or stale, refresh the application and verify the selected company. Financial valuation is not implemented in the current dashboard; some transaction pages can report not yet available when their native service data is absent.",
    evidence: "packages/wass-psti-inventory/components/native-inventory-app.tsx; packages/wass-psti-inventory/lib/native-inventory.ts; frontend/inventory-route.js"
  },
  {
    id: "material-sourcing-procurement", applicationId: "materials", module: "Procurement",
    title: "Open a material's procurement context",
    summary: "The material register can expose existing commercial and procurement details through its row actions when those capabilities are available.",
    prerequisites: "Material Sourcing is available and the selected material row has loaded.",
    steps: [
      "Open Material Sourcing and select All items.",
      "Find the material by part number or description.",
      "Select RFQ & procurement on the relevant row when the action is available.",
      "Review the procurement information returned for that material.",
      "Return to All items to continue reviewing the register."
    ],
    outcome: "The existing procurement view opens for the selected material without creating a new material or purchase order.",
    troubleshooting: "If RFQ & procurement is not available, confirm the selected material and the current signed application capability. Do not treat a live pricing preview as a saved pricing record.",
    evidence: "frontend/apps/MaterialSourcing/native-screen.js; frontend/apps/MaterialSourcing/procurement-workflow-ui.js; frontend/apps/MaterialSourcing/feature-capabilities.js"
  },
  {
    id: "board-backed-navigation", applicationId: "charter", module: "Board navigation",
    title: "Open Charter Navigator",
    summary: "Charter Navigator is a board-backed application using the shared CRM board runtime; its board-specific fields come from the existing board configuration.",
    prerequisites: "Charter Navigator is visible in the current workspace and its board is available.",
    steps: [
      "Open Charter Navigator from Applications.",
      "Use the existing board groups, items, columns and views that are displayed for this board.",
      "Open an item to review its current details.",
      "Use the board's existing actions and controls; do not assume fields from another application are present."
    ],
    outcome: "The existing Charter Navigator board opens without changing its board identity or workspace configuration.",
    troubleshooting: "If the board is unavailable, refresh the workspace board list. Board-specific fields are not inferred by the centralized manual.",
    evidence: "frontend/workspace-application-ownership.js; frontend/board/services/manifest.js",
    navigationOnly: true
  },
  {
    id: "aims-board-navigation", applicationId: "aims", module: "Board navigation",
    title: "Open APS AIMS",
    summary: "APS AIMS is a board-backed application using the shared CRM board runtime; its board-specific fields come from the existing board configuration.",
    prerequisites: "APS AIMS is visible in the current workspace and its board is available.",
    steps: [
      "Open APS AIMS from Applications.",
      "Use the existing board groups, items, columns and views that are displayed for this board.",
      "Open an item to review its current details.",
      "Use the board's existing actions and controls; do not assume fields from another application are present."
    ],
    outcome: "The existing APS AIMS board opens without changing its board identity or workspace configuration.",
    troubleshooting: "If the board is unavailable, refresh the workspace board list. Board-specific fields are not inferred by the centralized manual.",
    evidence: "frontend/workspace-application-ownership.js; frontend/board/services/manifest.js",
    navigationOnly: true
  },
  {
    id: "fm1-navigation-status", applicationId: "fm1-ticketing", module: "Navigation",
    title: "Navigate FM1 Ticketing",
    summary: "The FM1 navigation includes Overview, Tickets, Duty, Approvals, Assets & I/O, Preventive, Engineering, Commercial, Reports, Notifications and Administration.",
    prerequisites: "FM1 Ticketing is visible in the current workspace.",
    steps: [
      "Open FM1 Ticketing from Applications.",
      "Choose the section relevant to the task.",
      "Use the displayed ticket, duty, asset or reporting controls only when the current service presents them as available."
    ],
    outcome: "The selected FM1 section opens in the existing application.",
    troubleshooting: "The FM1 contract currently records executionStatus as AWAITING_ACCEPTANCE. This guide documents navigation only and does not certify the service as production-accepted.",
    evidence: "frontend/fm1/constants.js; docs/CP-FM1-CORE-04.md",
    navigationOnly: true
  },
  {
    id: "project-leads-navigation", applicationId: "project-leads", module: "Navigation",
    title: "Navigate Project Leads",
    summary: "The registered Project Leads application contains Workspace, Commercial, Delivery, Insights, People and Administration navigation groups.",
    prerequisites: "Project Leads must be exposed by the existing workspace navigation. It is not present in the current signed-in Work Management navigation snapshot.",
    steps: [
      "When Project Leads is available in Applications, open it using its existing workspace route.",
      "Use the displayed Home, Pipeline, All leads, Clients, Knowledge base, Commercial, Projects, Insights, Team or Administration sections that are enabled.",
      "Treat disabled navigation entries as unavailable until their existing native contracts are activated."
    ],
    outcome: "The existing Project Leads application opens through its registered route without changing workspace access.",
    troubleshooting: "If Project Leads is not listed, the centralized manual does not grant access or expose hidden application entries. Confirm the existing workspace navigation and access configuration.",
    evidence: "frontend/apps/ProjectLeads/registration.js; frontend/apps/ProjectLeads/navigation.js; frontend/workspace-application-routing.js",
    navigationOnly: true
  },
  {
    id: "fueltrans-create-ticket", applicationId: "fueltrans", module: "Create Ticket",
    title: "Create a FuelTrans support ticket",
    summary: "The native ticket composer uses three steps: Client & Location, Classification and Issue Details. Ticket IDs are allocated by the server.",
    prerequisites: "FuelTrans Support Portal is available and the existing Create Ticket action is visible to the current session.",
    steps: [
      "Open FuelTrans Support Portal and select Create Ticket.",
      "In Client & Location, choose the client organization, then enter Station ID and Station Name.",
      "In Classification, choose Category, System Type, Priority Level and Operational Impact.",
      "Add estimated downtime and affected terminals or lanes when known.",
      "For Critical priority, provide the required escalation justification and estimated affected transactions.",
      "In Issue Details, enter an issue title of at least five characters and a description of at least twenty characters.",
      "Choose the Reporting Channel. Add optional evidence files when needed; supported files are JPEG, PNG, WebP, PDF or text, up to five files and the displayed size limits.",
      "Review the three steps and select Submit. Ticket ID is assigned automatically after creation."
    ],
    outcome: "The ticket is created through the existing FuelTrans ticket workflow. Selected evidence files upload after ticket creation.",
    troubleshooting: "If a step cannot continue, review its required fields and displayed validation. Critical priority requires the additional justification and affected-transaction count. Rich-text formatting and authoritative personnel selection remain incomplete in the native conversion; do not assume those source features are available.",
    evidence: "frontend/fueltrans/create-ticket-view.js; frontend/fueltrans/ticket-create16.js; frontend/fueltrans/ticket-domain.js"
  },
  {
    id: "fueltrans-filter-ticket-queue", applicationId: "fueltrans", module: "Ticket Queue",
    title: "Search and filter the FuelTrans Ticket Queue",
    summary: "Ticket Queue and My Claimed Tickets use server-side search, status tabs and client, priority, system and date filters.",
    prerequisites: "FuelTrans has loaded the current workspace ticket list.",
    steps: [
      "Open FuelTrans Support Portal and select Ticket Queue.",
      "Search by the available ticket, client, station or issue fields. Search terms are limited to 80 characters.",
      "Choose the All, Open or Resolved status tab.",
      "Use Client, Priority and System filters when available.",
      "Set From and To dates to narrow the operational-date range, then choose Recent or Oldest sorting.",
      "Use the pager to move through the filtered results.",
      "Open a ticket card to review its details and activity.",
      "Select My Claimed Tickets when you need the separate list of tickets assigned to you."
    ],
    outcome: "The queue displays the matching server-filtered ticket page and retains the selected list context.",
    troubleshooting: "Clear filters if a ticket is missing. My Claimed Tickets appears only when the existing FuelTrans role can claim tickets. Do not infer that a ticket was claimed merely because it is visible in the general queue.",
    evidence: "frontend/fueltrans/app.js; frontend/fueltrans/queue-filters15.js; frontend/fueltrans/queue-view26.js; frontend/fueltrans/ticket-domain.js"
  },
  {
    id: "fueltrans-analytics-audit", applicationId: "fueltrans", module: "Analytics & Audit",
    title: "Review FuelTrans Analytics and Audit",
    summary: "The analytics workspace contains Executive, Analytics, Lifecycle, Client, Downtime, Technicians, Audit Trail and Export sections.",
    prerequisites: "FuelTrans Analytics & Audit is visible and its existing ticket, event and station snapshots have loaded.",
    steps: [
      "Open FuelTrans Support Portal and select Analytics & Audit.",
      "Choose Executive for the summary, Analytics for ticket breakdowns, Lifecycle for age/response/resolution, or Client for client and station views.",
      "Use Downtime and Technicians to review their corresponding metrics.",
      "Open Audit Trail and select All Events, Created, Status changes, Assignments or Archive & delete.",
      "Open Export and select an available period: All Time, Today, Last 7 Days, Last 30 Days, Last 6 Months, Last 12 Months or Custom Range.",
      "Generate the report using the existing Excel or PDF export controls."
    ],
    outcome: "The selected report view uses the loaded authorized ticket and audit snapshots. Unrecorded values are not estimated.",
    troubleshooting: "If a chart or report has no data, confirm the selected period and current ticket snapshot. Missing ticket fields are treated as not recorded, not calculated from assumptions.",
    evidence: "frontend/fueltrans/analytics-audit01.js; frontend/fueltrans/app.js"
  },
  {
    id: "talkbox-create-and-track-issue", applicationId: "talkbox", module: "Issue workspace",
    title: "Create and track a TalkBox issue",
    summary: "TalkBox provides a searchable issue overview with status and target-date information, an issue detail drawer, discussion updates and follow-up actions.",
    prerequisites: "TalkBox is available and its existing native issue list has loaded. The New issue control appears when the current session can edit.",
    steps: [
      "Open TalkBox and select Refresh if you need the latest signed issue list.",
      "Use Search issues and Status to find existing issues, then select Apply. Select Clear to reset the filters.",
      "Select New issue when the control is available and complete the existing issue form.",
      "Open an issue from its name or View details.",
      "Review its status, target date, assigned people, discussion updates, attachments and subtasks.",
      "Use the available detail actions to edit the issue, assign members, correct tracked time, start or stop the timer, post an update or archive the issue.",
      "Use Load more issues when additional pages are available."
    ],
    outcome: "The issue and its details are read from the existing Toolbox Issues workspace. Changes use the current signed TalkBox RPC workflow.",
    troubleshooting: "If an issue is archived or unavailable, return to the active issue list. Threaded replies, attachment removal and server timers appear only when the corresponding existing capability is available.",
    evidence: "frontend/talkbox-ui.js; frontend/talkbox-native.js; frontend/talkbox-application.js"
  },
  {
    id: "talkbox-meeting-sheet", applicationId: "talkbox", module: "Meeting operations",
    title: "Run a TalkBox meeting sheet",
    summary: "TalkBox supports dated meeting sheets, linked issues, saved notes, meeting history and a CSV report when the report link is available.",
    prerequisites: "TalkBox meeting operations and the existing meeting records have loaded.",
    steps: [
      "Open TalkBox and choose the Meeting date.",
      "Select Enter Meeting to open the meeting sheet for that date.",
      "Review the main issues log and the current status, target date and assigned people.",
      "Update issue status using the inline status control when it is available.",
      "Enter the meeting summary, decisions and next actions in the meeting notes area.",
      "Select Save meeting notes to persist the meeting notes.",
      "Return to Meeting overview and use Meeting history to reopen a saved meeting sheet.",
      "Use Download report CSV when the saved meeting report link is available."
    ],
    outcome: "The existing meeting record stores the selected date, linked issue IDs, carry-over and notes. Meeting status changes continue to use the existing issue workflow.",
    troubleshooting: "If meeting history is unavailable, refresh TalkBox and retry. An unsaved meeting note is not a persisted meeting record.",
    evidence: "frontend/talkbox-ui.js; frontend/talkbox-native.js"
  },
  {
    id: "tool-traceability-review-request", applicationId: "tools", module: "Request lifecycle",
    title: "Review, approve and return a Tool Traceability request",
    summary: "Requests move through Pending Approval, Borrowed, Returned or Rejected. Overdue is a derived display status for a borrowed request past its return date.",
    prerequisites: "The request appears in the existing Tool Traceability list and the relevant action is available in the current session.",
    steps: [
      "Open My Requests and select the request reference.",
      "Review its leader, team members, borrow dates, purpose, tools, updates and attachments.",
      "Use Approve or Reject request when the request is Pending Approval and the corresponding action is available.",
      "For a Borrowed request, select Record full return only after all borrowed items have physically been returned.",
      "If the request is Rejected, use Resubmit when the existing edit/resubmit action is available.",
      "Refresh the request list and reopen the record to verify its recorded status.",
      "Returned tools appear in Inspection Queue. Physically inspect each item before using Release after inspection."
    ],
    outcome: "The existing request lifecycle records the selected action. Returned equipment is not made Available until its inspection release is confirmed.",
    troubleshooting: "If an action is unavailable, review the request state and the controls shown for the current session. If a submission outcome is uncertain, refresh before retrying to avoid duplicate actions.",
    evidence: "frontend/apps/ToolTraceability/dashboard.js; frontend/apps/ToolTraceability/model.js; frontend/apps/ToolTraceability/repository.js"
  },
  {
    id: "timetracker-clock-session", applicationId: "timetracker", module: "Clock",
    title: "Start and end a TimeTracker attendance session",
    summary: "The Clock screen records an attendance session using the selected work location and a fresh GPS fix when starting or ending the session.",
    prerequisites: "TimeTracker is available, your department is assigned and the existing signed clock service reports that live writes are ready.",
    steps: [
      "Open TimeTracker and select Clock.",
      "Before starting a session, choose the Work Location. Office-Base Duty and Offsite (Home) are available quick selections.",
      "Check that your assigned department is displayed.",
      "If Offsite (Home) requires a Work Plan for your account or OJT mode, enter the work plan before starting.",
      "Select Start session and allow the browser/device location request so the current GPS fix can be captured.",
      "When ending the active session, review the displayed location and department, then select End session. A fresh GPS fix is requested for clock-out.",
      "If the previous write result is uncertain, select Verify session status instead of submitting a second attendance write."
    ],
    outcome: "A successful signed clock-in or clock-out is confirmed by the existing TimeTracker service and displayed in the attendance console.",
    troubleshooting: "If Start session is disabled, check the department assignment, GPS readiness, pending-write state and server-side write readiness. If the screen reports that a prior status needs verification, verify before retrying. A disabled write is not a saved attendance record.",
    evidence: "frontend/apps/TimeTracker/ui/components/TimeTrackerClockScreen.js; frontend/apps/TimeTracker/time-tracker-section-navigation.js"
  },
  {
    id: "timetracker-leave-request", applicationId: "timetracker", module: "Leave Manager",
    title: "File and track a TimeTracker leave request",
    summary: "The Leave Manager supports employee leave requests, HR review, status filters, leave balances, decision history and CSV export.",
    prerequisites: "TimeTracker Leave Manager is available and the existing signed leave service has loaded.",
    steps: [
      "Open TimeTracker and select Leave Manager.",
      "Choose File Leave.",
      "Select the leave type and enter the From and To dates.",
      "Review the calculated duration. Working days exclude Saturdays and Sundays.",
      "Enter the reason and submit the request.",
      "Open Requests to review the request status, filing date and decision history.",
      "Use the status, leave type and date filters to find a request. Use Export when you need the filtered request list as CSV.",
      "Open Balances to review the available leave credits and their remaining amounts."
    ],
    outcome: "The request is recorded as Pending and appears in the existing leave request list. Pending requests do not deduct leave credits.",
    troubleshooting: "If the request is not listed, clear filters and refresh the signed leave snapshot. A decision or balance change is shown only after the existing leave workflow records and returns it.",
    evidence: "frontend/apps/TimeTracker/time-tracker-leave.js; frontend/tests/time-tracker-leave.test.mjs"
  },
  {
    id: "fueltrack-lightfuels", applicationId: "fueltrack", module: "LightFuels",
    title: "Process a FuelTrack+ LightFuels request",
    summary: "LightFuels separates physical refueling confirmation from the final amount, fuel quantity and receipt details.",
    prerequisites: "The signed LightFuels queue and refueling workflow are connected and the request appears in the active queue.",
    steps: [
      "Open FuelTrack+ and select LightFuels.",
      "Review the Active Requests queue and choose the correct vehicle or container request.",
      "Select Mark as Refueling Done only after the physical refueling has actually been completed.",
      "Confirm the first step to save the signed refueling completion.",
      "Enter the Actual Amount and Fuel Quantity in liters.",
      "Add the Invoice / Receipt Number when available and attach an optional private receipt image.",
      "Select Save & Complete to record the final transaction details.",
      "Review the completed request in Transaction History and use its existing receipt action when available."
    ],
    outcome: "The request moves through Awaiting Refueling, Refueling Done and Processed using the existing signed transaction service.",
    troubleshooting: "If the queue is unavailable, no request or completion totals are inferred from board items. If the second step does not load, refresh the signed queue and verify the first transaction before retrying.",
    evidence: "frontend/apps/FuelTrack/ui/components/FuelTrackLightFuels.tsx"
  },
  {
    id: "fueltrack-activity-center", applicationId: "fueltrack", module: "Activity",
    title: "Search and export FuelTrack+ activity",
    summary: "The Activity Center provides an audit timeline with event-type filters, event details and export of the current matching events.",
    prerequisites: "FuelTrack+ Activity has loaded the existing signed audit event snapshot.",
    steps: [
      "Open FuelTrack+ and select Activity.",
      "Enter a term in Search activity to find a request reference, actor or event detail.",
      "Choose All, Submitted, Approved, Rejected or Completed to filter event types.",
      "Expand an event to review its actor, event type, details and request reference.",
      "Select Export to download the matching events from the current view."
    ],
    outcome: "The Activity Center displays the matching audit events and their recorded details.",
    troubleshooting: "If the timeline is unavailable, refresh the signed event snapshot. A missing event is not proof that an operation completed; verify the request in All Requests.",
    evidence: "frontend/apps/FuelTrack/ui/components/FuelTrackActivity.tsx"
  },
  {
    id: "materials-request-lifecycle", applicationId: "materials", module: "Material Requests",
    title: "Create and follow a Material Sourcing request",
    summary: "The request lifecycle supports My Requests, Request Queue and Release Queue with request details, comments, attachments and status actions.",
    prerequisites: "Material Sourcing is available and the existing signed request service exposes the required request capability.",
    steps: [
      "Open Material Sourcing and choose My Requests, Request Queue or Release Queue. Warehouse users see Release Queue in place of Request Queue.",
      "Select New request when the control is available.",
      "Enter the request name, request type, source inventory, invoice type, requested quantity and remarks as applicable.",
      "Submit the request and open it from the appropriate request list.",
      "Review its status, requestor, quantity, description, price, stock code, available quantity, comments and attachments.",
      "Use the available Edit, Approve, Reject or Release action according to the request's current state.",
      "Add a comment or upload an attachment when those controls are available.",
      "Refresh the request and verify its recorded status before continuing."
    ],
    outcome: "The request is created or updated through the existing Material Request Hub workflow. Approved requests remain unreleased until the existing release action records the release.",
    troubleshooting: "If New request or a decision action is absent, the current signed capability projection does not expose that action. A rejected request edit does not automatically return it to Pending approval. If a write result is uncertain, check My Requests or reopen the request before retrying.",
    evidence: "frontend/apps/MaterialSourcing/request-lifecycle-ui.js; frontend/apps/MaterialSourcing/feature-capabilities.js"
  },
  {
    id: "materials-bulk-import", applicationId: "materials", module: "Bulk Import",
    title: "Preview and import new Material Sourcing records",
    summary: "Bulk Import accepts CSV or XLSX workbooks, reviews one material per row and never overwrites an existing material.",
    prerequisites: "The existing Bulk Import control and signed material creation capability are available.",
    steps: [
      "Open Material Sourcing and select Bulk Import.",
      "Download the CSV template or choose a CSV/XLSX workbook.",
      "Select the worksheet and choose Preview import.",
      "Review the ready, skipped and rejected row counts and inspect the row-level preview.",
      "Confirm that existing part numbers, including archived records, and repeated part numbers are skipped; invalid rows are rejected.",
      "Select Import reviewed new materials to process the ready rows.",
      "Review the verified material receipts and refresh the register.",
      "If an import is interrupted, re-select the same workbook and worksheet, preview again and use the existing recovery flow."
    ],
    outcome: "Each ready material is saved as a separate atomic operation. A workbook may partially complete; existing records are not overwritten.",
    troubleshooting: "If an import stops, some rows may already have committed. Re-select the same worksheet and preview to reconcile saved receipts before attempting another import. A recovered receipt proves prior creation, not unchanged current values.",
    evidence: "frontend/apps/MaterialSourcing/bulk-import-ui.js; frontend/apps/MaterialSourcing/bulk-import.js"
  },
  {
    id: "materials-batch-operations", applicationId: "materials", module: "Batch Operations",
    title: "Apply a reviewed Material Sourcing batch operation",
    summary: "Batch operations support editing one field, archiving or restoring a selected set of materials, with separate verified transactions per item.",
    prerequisites: "The existing Batch operations control and corresponding signed board capability are available.",
    steps: [
      "Open Material Sourcing and select Batch operations.",
      "Choose Edit field, Archive or Restore.",
      "Select the materials to include in the batch.",
      "For Edit field, choose one field and enter its new value.",
      "Select Review selected materials and inspect every planned change.",
      "Confirm Apply reviewed batch.",
      "Review the per-item result and refresh the board before starting another batch."
    ],
    outcome: "The reviewed action is applied one material at a time. A failed or uncertain item stops further writes.",
    troubleshooting: "If a batch stops, the remaining rows were not attempted. Refresh the board and reconcile the affected item before retrying. Commercial fields continue to use their existing validation.",
    evidence: "frontend/apps/MaterialSourcing/batch-operations-ui.js; frontend/apps/MaterialSourcing/batch-operations.js"
  },
  {
    id: "materials-add-material-capability", applicationId: "materials", module: "Material Register",
    title: "Create a Material Sourcing register entry as a Requestor",
    summary: "A signed registerCreate capability exposes a Requestor-specific Add Material form for ordinary material fields, separate from the Admin pricing and supplier form.",
    prerequisites: "Material Sourcing is available, the existing MRH role is REQUESTOR, the signed bootstrap returns registerCreate: true, and the required public columns are activated.",
    steps: [
      "Open Material Sourcing and select All items, then Add Material.",
      "Confirm that the Requestor form is displayed. It uses Identification, Quantity & Lead Time and Schedule sections and does not show Pricing & Cost or Supplier fields.",
      "Enter the Item name (part number). This is required.",
      "Complete the enabled ordinary fields: Source type (Local or Import), Brand, Material description, Quantity, Leadtime (weeks), Date required and RFQ Ref No. Follow the required-field markers shown by the current form.",
      "Confirm that the original Main group is retained.",
      "Select Add Material and wait for the signed creation receipt.",
      "Return to All items, refresh the register and verify that the new part number appears.",
      "If the save result is uncertain, select Recover previous save and let the existing receipt workflow reconcile it before trying another submission."
    ],
    outcome: "The requestor-specific workflow creates one material register entry using ordinary public fields and an idempotent receipt. It does not grant Admin or commercial-edit privileges.",
    troubleshooting: "If the Requestor form is not exposed, confirm the existing signed bootstrap role and registerCreate capability. If a public column is unavailable, use the existing schema activation workflow. Do not enter Buying Price, Currency, Shipping Cost or Vendor Details in the Requestor workflow; those fields are not part of its contract. Requestor creation does not enable bulk import, batch operations, archive/restore or Admin capabilities.",
    evidence: "docs/CP-MS-REGISTER-REQUESTOR-CREATE.md; frontend/apps/MaterialSourcing/native-entry.js; frontend/apps/MaterialSourcing/feature-capabilities.js; frontend/material-sourcing-add-material.js; frontend/material-sourcing-atomic-create.js; frontend/tests/material-sourcing-requestor-register.test.mjs; supabase/migrations/20261214042825_cp_ms_register_requestor_create.sql"
  },

  {
    id: "order-intake-create-po", applicationId: "orders", module: "Purchase orders",
    title: "Create and verify a new Order Intake purchase order",
    summary: "The native New PO form groups basic information, financial details, assignment and vendor, and status and notes, with a live VAT and gross-profit preview.",
    prerequisites: "Order Intake is available and the existing signed native Order Intake service is ready.",
    steps: [
      "Open Order Intake and select New PO.",
      "In Basic Information, enter the PO number, client name, PO date, date received, delivery date and industry.",
      "In Financial Details, select PHP, USD or EUR, enter the VAT-inclusive PO amount, VAT rate and procurement expenses. Review the live VAT-exclusive amount, VAT and gross-profit preview.",
      "In Assignment & Vendor, enter the buyer in charge and end user in charge, then select the company and account manager.",
      "Review the default status and add notes when needed.",
      "Confirm that all three dates are valid, delivery date is not earlier than PO date, and the PO amount is greater than zero.",
      "Save the order and wait for the native service response.",
      "Open All Orders, refresh if needed, and open the new PO to verify the saved fields and financial values."
    ],
    outcome: "A native purchase order is created and read back from the existing Order Intake service. The financial preview is reconciled against the saved order.",
    troubleshooting: "PO number, client name, company, industry and currency are required. If the save response is uncertain, check All Orders and reopen the record before creating another PO. Historical orders retain their original source data and are not editable through the native editor.",
    evidence: "frontend/order-intake-ui.js; frontend/order-intake-editor.js; frontend/order-intake-native.js; frontend/order-intake-projections.js"
  },
  {
    id: "order-intake-workflow", applicationId: "orders", module: "Order workflow",
    title: "Track Order Intake workflow status and archive orders",
    summary: "The workflow board groups purchase orders into intake, procurement, logistics, receiving and delivery, completed and cancelled stages.",
    prerequisites: "Order Intake has loaded the current order snapshot and the relevant status or archive action is displayed for the selected record.",
    steps: [
      "Open Order Intake and select Workflow to review the pipeline.",
      "Review the stage totals and the order cards in each status lane.",
      "When a card is draggable, move it to the intended status lane. Otherwise open the order and select Change status when that action is available.",
      "Use the displayed workflow status sequence: Working on it, Processed, PO Issued to Supplier, PO Acknowledged, Waiting for Delivery, In Transit, Customs Clearance, Delayed, Arrived, Receiving Report, Delivered, Collected and Closed. Cancelled is a terminal status.",
      "Open the order detail to review the recorded progress and latest activity entries.",
      "To remove an active order from the active list without deleting its history, choose Archive order when available.",
      "Open Archived orders and use Restore order to return an archived record to the active registry with its existing status.",
      "Refresh and reopen the record to verify the current status and archived state."
    ],
    outcome: "The native order lifecycle records the status or archive change and retains the order record and its activity history.",
    troubleshooting: "Cancelled and Closed orders do not expose the normal status transition action. If a drag or save outcome is uncertain, refresh and reopen the order before retrying. Historical records may have different editable fields from native orders.",
    evidence: "frontend/order-intake-ui.js; frontend/order-intake-lifecycle.js; frontend/order-intake-native.js"
  },
  {
    id: "inventory-stock-movements", applicationId: "inventory", module: "Stock Movements",
    title: "Record a WASS/PSTI stock movement or physical count",
    summary: "Stock Movements records stock-in, stock-out, adjustments and physical counts, then displays location balances and the movement ledger.",
    prerequisites: "WASS/PSTI Inventory has loaded the active item and location master data and the native stock movement service is available.",
    steps: [
      "Open WASS/PSTI Inventory and select Stock Movements.",
      "Select the stock item and the location where the movement occurred.",
      "For a normal movement, choose Stock in, Stock out or Adjustment (+/−). Enter the quantity and a reason. Add a reference when available.",
      "For a physical count, select Physical stock count, choose the location and wait for the current balance to load.",
      "Review the displayed observed on-hand and reserved quantities. Enter the actual physical total counted, not the difference.",
      "Enter the count reason and select Reconcile physical count.",
      "Wait for the saved transaction confirmation. Review On hand, Reserved and Available at each location and inspect the movement history.",
      "Use Load more movements when additional ledger entries are available."
    ],
    outcome: "A committed movement or physical count is recorded in the native inventory ledger and reflected in the location balance.",
    troubleshooting: "A stock item and location are required. Stock-out and stock-in quantities must be positive; an adjustment may be positive or negative. If the transaction result is uncertain, use the displayed retry-original-command flow before starting another transaction. If the native service is unavailable, do not treat the form as a completed movement.",
    evidence: "packages/wass-psti-inventory/components/native-inventory-operations.tsx; packages/wass-psti-inventory/lib/native-inventory.ts"
  },
  {
    id: "inventory-transfer-requisition", applicationId: "inventory", module: "Transfers and Requisitions",
    title: "Create and process inventory transfers and department requisitions",
    summary: "Transfers move compatible inventory between company/location destinations; requisitions record department purpose, approval, issue and return quantities. Both support multi-item documents.",
    prerequisites: "Inventory items, units and locations are available, and the native Transfers or Requisitions service is ready.",
    steps: [
      "Open Inventory and select Transfers or Requisitions.",
      "For a transfer, select the source item and source location, then select a compatible destination item and destination location. The source and destination items must use the same unit.",
      "For a requisition, select the stock item and location, then enter the requesting department and purpose.",
      "Enter a positive quantity. To create a multi-item document, select Multi-item document, add at least two lines and complete each line.",
      "Select Create transfer or Create requisition and wait for the saved document confirmation.",
      "Open the document register and review the document status and line quantities.",
      "For a transfer, follow the displayed draft, submit, approve, dispatch and receive actions. Enter the received quantity for each line.",
      "For a requisition, follow the requested, approve, issue and return actions. Enter the quantity for each issue or return.",
      "Refresh the register and verify each document and line status."
    ],
    outcome: "The native document and its line-level quantities are recorded. Multi-item approval, dispatch and cancellation actions apply to the whole document; receipt, issue and return quantities are entered per line.",
    troubleshooting: "Transfers require compatible source and destination item units and locations belonging to the selected companies. Multi-item documents require 2–50 lines. If an action result is uncertain, reconcile the existing command receipt before creating another document.",
    evidence: "packages/wass-psti-inventory/components/native-inventory-operations.tsx; packages/wass-psti-inventory/lib/native-inventory.ts"
  },
  {
    id: "inventory-purchasing", applicationId: "inventory", module: "Purchasing",
    title: "Create a supplier purchase and receive a delivery",
    summary: "Purchasing creates a draft against a selected company and supplier, supports multiple item lines and source context, and records delivery receipts separately from the purchase draft.",
    prerequisites: "The Purchasing screen, supplier directory, active items and locations are available through the native inventory service.",
    steps: [
      "Open WASS/PSTI Inventory and select Purchasing, then choose New purchase.",
      "Select the purchasing company and supplier.",
      "Enter the purchase or fulfillment reference, currency, order date and expected delivery date.",
      "Optionally link an existing supplier PO, RFQ quotation, customer PO context or Fund request context when the matching source record is available. A customer PO is context only, not receiving authority.",
      "Add one or more purchase lines. For each line, select an active item and location, then enter a positive quantity and non-negative unit price.",
      "Select Create purchase and verify the saved draft in the purchase register.",
      "Use the available status actions shown for the current purchase.",
      "When a delivery arrives, enter its delivery reference and the quantity received for each delivered line, leaving undelivered lines blank, then select Post receipt.",
      "Review receipt history and the remaining outstanding quantity. Use the displayed close-remainder action only when the purchase workflow indicates it is available."
    ],
    outcome: "The supplier purchase draft and each posted delivery receipt are recorded separately. Received quantities and outstanding quantities are shown from the native purchase records.",
    troubleshooting: "A supplier and at least one item line are required. Each line requires a location, positive quantity and valid unit price. Do not use an Order Intake customer PO as supplier receiving authority. If a receipt result is uncertain, refresh the purchase and receipt history before posting again.",
    evidence: "packages/wass-psti-inventory/components/native-purchasing.tsx; packages/wass-psti-inventory/lib/native-inventory.ts"
  },
  {
    id: "inventory-reports", applicationId: "inventory", module: "Reports",
    title: "Run and export WASS/PSTI Inventory reports",
    summary: "The read-only report catalog includes stock on hand, movements, purchases, receipts, transfers, requisitions, historical stock, monthly activity, categories, stocktakes and replenishment.",
    prerequisites: "Inventory Reports is available and the selected report data is accessible from the native inventory service.",
    steps: [
      "Open WASS/PSTI Inventory and select Reports.",
      "Choose a report type: Stock on hand, Stock movement ledger, Purchase and receiving register, Delivery receipt history, Intercompany transfers, Department requisitions and returns, Historical stock quantity, Monthly movement activity, Active items by category, Physical count reconciliation or Minimum-stock replenishment.",
      "For report types that require a date range, enter From date and Through date in Philippine time. For historical stock, enter the Through date.",
      "Select Run report and review the displayed report note, selected company and date scope.",
      "Use Load more report rows to retrieve additional pages when available.",
      "Select Print report, Export report CSV or Export report XLSX (Excel workbook) to produce the report using the displayed filters."
    ],
    outcome: "The selected read-only report is displayed and can be printed or exported with the same filter scope.",
    troubleshooting: "Date fields appear only for report types that use date ranges. Some reports are current snapshots and do not accept dates. Inventory reports explicitly exclude financial valuation; replenishment suggestions do not create purchase orders.",
    evidence: "packages/wass-psti-inventory/components/native-reports.tsx; packages/wass-psti-inventory/lib/inventory-reports.ts"
  },
  {
    id: "worktracer-team-insights", applicationId: "daily-department-activity", module: "Team Insights",
    title: "Review WorkTracer Team Insights",
    summary: "Team Insights compares task volume, completion and individual contributions across departments using the current task filters.",
    prerequisites: "WorkTracer Portal has loaded the task and organizational directory snapshots.",
    steps: [
      "Open WorkTracer Portal and select Team Insights.",
      "Choose the reporting department or All departments and set the date scope using the date picker, Today or All dates.",
      "Use Employee and Category filters to narrow the task set. Use Task owner and Deadline filters when those controls are displayed.",
      "Review personnel in scope, matching tasks, active contributors and completion rate.",
      "Compare the department cards for task totals, reporting contributors and completed tasks.",
      "Select View team to review the selected department's people or Open tasks to return to its matching task list.",
      "Review the personnel task overview table for total, pending, in-progress and completed tasks."
    ],
    outcome: "Team Insights displays department and employee counts derived from the selected filters and the current task snapshot.",
    troubleshooting: "A completion rate is not calculated when there are no matching tasks. Task counts follow the applied filters; current organizational departments and reporting assignments are distinct sources and must not be treated as interchangeable.",
    evidence: "frontend/apps/DailyDepartmentActivity/activity-screen.js; frontend/apps/DailyDepartmentActivity/activity-controller.js"
  },
  {
    id: "worktracer-employee-setup", applicationId: "daily-department-activity", module: "Employee Setup",
    title: "Maintain WorkTracer employees, departments and categories",
    summary: "Employee Setup organizes reporting personnel, top-level departments and units, and task categories used to classify and filter work.",
    prerequisites: "WorkTracer Portal has loaded the Employee Setup directory and the relevant edit or create control is visible.",
    steps: [
      "Open WorkTracer Portal and select Employee Setup.",
      "Use Search setup to find an employee, department, unit or category.",
      "In Employees, review assigned people and the Waiting for assignment list when it is present. Select Assign or Edit to update the reporting department, company, employee ID, position or supervisor status.",
      "In Departments, review top-level departments and their units. Select New department or Edit when the control is available.",
      "In Categories, select New category or Edit to maintain the labels used to classify and filter tasks.",
      "Save the selected change and refresh Employee Setup to verify the updated directory.",
      "When changing the supervisor, note that making someone the supervisor replaces the current supervisor of that department or unit."
    ],
    outcome: "Employee, department and category reference changes are reflected in the WorkTracer directory used by task assignment and reporting.",
    troubleshooting: "Employee Setup reporting assignments affect Task Traceability only. The Teams organizational department and AGT/historical activity records remain separate. If a control is not displayed, do not assume that the underlying capability is available.",
    evidence: "frontend/apps/DailyDepartmentActivity/activity-screen.js; frontend/apps/DailyDepartmentActivity/activity-controller.js"
  },
  {
    id: "intracom-discussion-feed", applicationId: "intracom", module: "Discussion Feed",
    title: "Find, follow and reply to an IntraCom discussion",
    summary: "Discussion Feed searches discussion content and supports department, type, priority, status, owner and date filters, with a thread detail timeline and available reply actions.",
    prerequisites: "IntraCom Portal has loaded its native discussion directory and thread list.",
    steps: [
      "Open IntraCom Portal and select Discussion Feed.",
      "Enter a search term to find a discussion by reference, title, description, replies or resolution.",
      "Set Department, Type, Priority, Status, Owner, From and To filters as needed, choose a sort order and select Apply filters.",
      "Open a matching discussion to review its original post, owner, status, replies, timeline and resolution history.",
      "Use Follow or Mark read/Mark unread when those controls are displayed.",
      "Post a reply when the thread is open and the Post a reply form is available. You may quote a visible reply or mention a participant using the displayed controls.",
      "Use Rename, Pin or Delete only when the corresponding action is displayed for the thread.",
      "Return to Discussion Feed and refresh or load more results when needed."
    ],
    outcome: "The selected discussion and its recorded replies, timeline and resolution state are displayed from the native IntraCom repository.",
    troubleshooting: "A closed thread does not display the normal reply form. Search filters must be applied before using the matching list. If a discussion action is unavailable, verify the thread's current state and the actions displayed for that thread.",
    evidence: "frontend/apps/Intracom/ui/NativePortal.js; frontend/apps/Intracom/ui/messaging-service.js"
  },
  {
    id: "intracom-department-workspaces", applicationId: "intracom", module: "Department Workspaces",
    title: "Browse IntraCom Department Workspaces",
    summary: "Department Workspaces lists the departments available to the signed CRM account and separates pinned, active and closed discussions.",
    prerequisites: "IntraCom Portal has loaded its department directory and native discussions.",
    steps: [
      "Open IntraCom Portal and select Department Workspaces.",
      "Select a department tile to open its discussion workspace.",
      "Review Pinned threads, Active threads and Closed threads.",
      "Open a thread to review its details and recorded activity.",
      "Select New thread in this department when that control is displayed.",
      "Use Load more to retrieve additional discussion records when available."
    ],
    outcome: "The selected department workspace displays its real native discussions and their current status groups.",
    troubleshooting: "If a department is not listed, the current directory did not expose it to the signed CRM account. A New thread control is displayed only for departments that can post.",
    evidence: "frontend/apps/Intracom/ui/NativePortal.js"
  },
  {
    id: "intracom-daily-toolbox", applicationId: "intracom", module: "Daily Toolbox",
    title: "Use the IntraCom Daily Toolbox briefing",
    summary: "Daily Toolbox presents saved or live workload, status queues, department/owner scope and a presentation mode. Its schedule controls appear only when the current service exposes them.",
    prerequisites: "IntraCom Daily Toolbox has loaded a saved briefing or the current live workload.",
    steps: [
      "Open IntraCom Portal and select Daily Toolbox.",
      "Review the briefing date, status-as-of time, schedule and current mode: Morning briefing, Last successful briefing or Live workload.",
      "Choose the briefing scope. Select All Group Workspaces or a listed workspace; HR & Administration appears only when the service exposes that scope.",
      "Select an owner or All owners, then choose Apply scope.",
      "Select a status queue to review the corresponding discussions and workload counts.",
      "Select Open live view to switch to current workload. Select Return to saved briefing when a saved briefing is available.",
      "Select Presentation mode to display the briefing, then Exit presentation to return to the normal view.",
      "If the scheduled briefing reports an error or pending run, use the displayed last successful snapshot and its recorded timestamp rather than treating it as today's completed snapshot."
    ],
    outcome: "The briefing displays the selected saved or live workload scope and its recorded status queues.",
    troubleshooting: "A saved snapshot and a live workload have different timestamps and should not be described as the same data. If schedule settings are displayed, use the existing start-time and workday controls and verify the saved schedule. The legacy fallback may show live workload only and does not provide scheduled snapshots.",
    evidence: "frontend/apps/Intracom/ui/NativePortal.js; frontend/apps/Intracom/ui/messaging-service.js"
  },
  {
    id: "intracom-management-reports", applicationId: "intracom", module: "Management Reports",
    title: "Run IntraCom Management Reports",
    summary: "Management Reports summarizes published group discussion activity by week, contributor, thread creator, replies and department.",
    prerequisites: "The current IntraCom directory exposes the reporting view and its report snapshot has loaded.",
    steps: [
      "Open IntraCom Portal and select Management Reports.",
      "Enter the Start and End dates for the reporting period.",
      "Choose a Workspace or All Group Workspaces and select a Company or All companies.",
      "Select Apply filters and review the refreshed contributor count and timestamp.",
      "Review Weekly activity, Most Active Users, Most Thread Creators, Most Replies and Participation by Department."
    ],
    outcome: "The report displays the published activity snapshot for the selected date, workspace and company scope.",
    troubleshooting: "Management Reports is unavailable when the native repository does not expose reporting capability. The current report excludes HR; office attribution and Monthly Top 3 finalization are not available and must not be inferred from the displayed rankings.",
    evidence: "frontend/apps/Intracom/ui/NativePortal.js"
  },
  {
    id: "fueltrans-shift-handover", applicationId: "fueltrans", module: "Shift Handover",
    title: "Review the FuelTrans Shift Handover",
    summary: "Shift Handover shows the Shift A coverage countdown, L1 and L2 roster, and tickets flagged for handover.",
    prerequisites: "FuelTrans has loaded the signed ticket queue and role roster.",
    steps: [
      "Open FuelTrans Support Portal and select Shift Handover.",
      "Review the current Shift A status and the countdown to the next handover.",
      "Review the L1 Support and L2 Escalation rosters and the displayed on-shift availability.",
      "Review the Flagged for Handover ticket list.",
      "Open a flagged ticket to review its current details and activity.",
      "Use the previous/next pager when additional flagged tickets are available."
    ],
    outcome: "The handover view displays the current roster and the ticket queue snapshot for the selected workspace.",
    troubleshooting: "Shift A is 06:00–18:00 Asia/Manila. The current source explicitly states that there is no night-shift coverage; tickets resume next Shift A. Do not interpret the countdown as a separate night-shift service.",
    evidence: "frontend/fueltrans/roles01.js; frontend/fueltrans/app.js; frontend/fueltrans/queue-view26.js"
  },
  {
    id: "fueltrans-station-manager", applicationId: "fueltrans", module: "Station Manager",
    title: "Find and review a FuelTrans station record",
    summary: "Station Manager searches stations by Site ID or name, filters by network and presents site details, deployment categories and linked documents.",
    prerequisites: "FuelTrans Station Manager is available and the station registry has loaded. If the registry is unavailable, the page displays that its database update is not installed.",
    steps: [
      "Open FuelTrans Support Portal and select Station Manager.",
      "Enter a Site ID or station name in Search stations.",
      "Choose All networks or a specific network filter.",
      "Open a matching station to review its Site Details, hardware, FCC/dispenser, POS/business, site contact, deployment variables, Permit to Use and linked documents.",
      "Use the station tabs to review the relevant section. Use Sync to refresh the registry.",
      "When Add Station or Edit Station is displayed, complete the required Station ID, Company and Station name fields and save.",
      "Use the existing deployment-variable editor only when it is displayed and the required change has been confirmed."
    ],
    outcome: "The station list or selected station detail is displayed from the native FuelTrans station registry.",
    troubleshooting: "If the station registry is not installed, the page identifies the required migration and no station change can be completed. AnyDesk passwords are masked in the list; do not copy credentials into manuals, screenshots or shared messages.",
    evidence: "frontend/fueltrans/station-manager01.js; frontend/fueltrans/station-lookup18.js; frontend/fueltrans/app.js"
  },
  {
    id: "tool-traceability-catalog-log", applicationId: "tools", module: "Catalog and Traceability Log",
    title: "Search the Tool Traceability catalog and review request history",
    summary: "The catalog filters tools and equipment by search and category, while My Requests and Traceability Log show request states and linked tools.",
    prerequisites: "Tool Traceability has loaded its personnel, tool catalog and request snapshot.",
    steps: [
      "Open Tool Traceability and review the personnel chips for Team Leaders and Team Members.",
      "In the catalog, enter a tool or equipment search term and choose a category.",
      "Select an available catalog item to add it to the New Request draft. Items that are unavailable or have no stock cannot be selected.",
      "Open Traceability Log to review the request history, or switch to My Requests to review your own submissions.",
      "Use the All, Pending Approval, Borrowed, Overdue, Extension Requested, Returned and Rejected filters to narrow the list.",
      "Open View Details on a request to review its borrow window, linked tools, team and recorded activity.",
      "Refresh the snapshot when a request or tool status may have changed."
    ],
    outcome: "The selected catalog items and request records are shown from the existing Tool Traceability repository.",
    troubleshooting: "Overdue is a derived display state for a borrowed request past its return date. A returned item remains in Inspection Queue until the physical inspection and Release after inspection action are recorded.",
    evidence: "frontend/apps/ToolTraceability/dashboard.js; frontend/apps/ToolTraceability/model.js; frontend/apps/ToolTraceability/repository.js"
  }

];

export function manualArticles(applications: readonly ManualApplication[]): ManualArticle[] {
  const visible = new Set(applications.map(app => app.id));
  const authored = articles.filter(article => article.applicationId === "platform" || visible.has(article.applicationId));
  const starters = applications.map(app => ({
    id: "navigation:" + app.id, applicationId: app.id, module: "Getting started",
    title: "Open and navigate " + app.label,
    summary: app.sections?.length
      ? "Currently listed sections: " + app.sections.join(", ") + "."
      : "Open the application from the existing workspace navigation.",
    prerequisites: "The application is listed in your current workspace.",
    steps: ["Open " + app.label + " from the application directory or workspace sidebar.",
      "Wait for the existing application to finish loading.",
      "Select a section that is available in the application navigation."],
    outcome: "The application opens using its existing workspace route.",
    troubleshooting: "If sections are unavailable, return to the application and confirm your workspace, connection and current access. Detailed feature workflows require separate validation.",
    evidence: "Current workspace application navigation and route registry",
    navigationOnly: true,
  }));
  return [...authored, ...starters];
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function searchManual(
  applications: readonly ManualApplication[], query: string, applicationId = "all",
): ManualArticle[] {
  const labels = new Map(applications.map(app => [app.id, app.label]));
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return manualArticles(applications)
    .filter(article => applicationId === "all" || article.applicationId === applicationId)
    .map(article => {
      const title = normalize(article.title + " " + (labels.get(article.applicationId) ?? "Platform"));
      const body = normalize([article.module, article.summary, article.prerequisites, ...article.steps, article.outcome, article.troubleshooting].join(" "));
      return { article, score: terms.reduce((total, term) => total + (title.includes(term) ? 3 : body.includes(term) ? 1 : 0), 0),
        matches: terms.every(term => title.includes(term) || body.includes(term)) };
    })
    .filter(result => result.matches)
    .sort((a, b) => b.score - a.score)
    .map(result => result.article);
}
