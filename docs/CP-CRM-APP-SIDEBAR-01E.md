# CP-CRM-APP-SIDEBAR-01E | FuelTrans Support Portal

Once the native portal verifies a FuelTrans membership, it projects its existing allowed navigation links and ticket-queue badge to the CRM sidebar. The CRM does not reproduce FuelTrans role rules or show guessed links before that read. No ticket IDs, note contents, client records, receipts, or workflow actions are part of the projection.

Same-scope sidebar clicks and browser Back use the mounted portal's own route controller. A cold load or an unhandled route continues through the existing CRM router. The route controller still applies existing route eligibility and keeps ticket detail selection associated with its existing return view. Neither same-scope navigation nor the queue badge refresh rebuilds the CRM's embedded portal node.

The native portal menu remains the fallback on narrow screens, collapsed desktop, while searching the CRM sidebar, and until the signed projection is ready. Desktop hides the duplicate rail using shadow parts, without moving controls, changing roles, or adding a query for navigation. The existing scope, ticket CRUD, timer, station, roster and recovery contracts remain unchanged.

Acceptance: a signed viewer receives only the native allowed menu, no create/admin route is promoted, queue count is shared with the original rail, dashboard and ticket queue work with Back without remount, mobile retains the native menu, and no test submits a production ticket.
