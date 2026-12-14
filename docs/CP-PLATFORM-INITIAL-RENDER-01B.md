# CP-PLATFORM-INITIAL-RENDER-01B | Coordinated first-render pilot

Project Leads and IntraCom are initially mounted once inside the prepared CRM panel.
The renderer cannot be seen, clicked, or focused until eligible navigation is ready.
The workspace header, sidebar, and their controls stay usable. The preparation panel
is removed from the layout when the app is ready. Both apps keep their original
renderers, route controllers, signed authorization, and business reads.

The active group's links are reconciled in place. The app host, rail, app row, and
chevron stay mounted. Existing application-menu fold, search, focus, and scroll
behavior applies before the app is revealed. An app-owned menu remains the primary
surface in compact, folded, filtered, and sub-981px layouts. A user can explicitly
open the sidebar group without removing the tablet/phone menu. For IntraCom the
signed directory is enough to populate eligible headings; the feed and unread count
are not prerequisites for the navigation frame. Project Leads waits for the actual
authorized destination and its signed CRM parent, not unrelated optional views.
Failed loads retain the existing app error; prolonged waits offer a reload without
guessing links or exposing another scope. Disconnected host results are ignored.

Verification: run the browser fixture with the production style bundle. It covers
Project Leads, IntraCom, Inventory and WorkTracer at nine widths in both themes,
including 810/811 and 980/981. Hold the app's prepared body pending the signed menu,
then verify that the first visible frame has the intended navigation, keeps the
same shell/host and geometry, and leaves controls unaffected when a badge changes.
Also cover compact/folded layouts, failure, and a detached host. Existing signed
app tests remain the authority for navigation, record workflows, and access.
Inventory and WorkTracer are controls and are not moved behind the wait.
