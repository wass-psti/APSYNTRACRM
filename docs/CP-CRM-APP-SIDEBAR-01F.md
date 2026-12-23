# CP-CRM-APP-SIDEBAR-01F | Employee Evaluation

Tool Traceability and Toolbox Issues remain unchanged: the former is one screen with dialogs, and the latter is a board. This release moves the next existing app menu, Employee Evaluation's five management views (Employee Directory, Configuration, HR Analytics, GM and Supervisor), into the CRM sidebar.

Only the application controller's existing signed management snapshot can expose these views. Personal and supervisor-team users retain their original single-view entry with no management submenu. The sidebar publishes labels and a selected view only, not HR records, scores or personnel identities.

The directory retains its existing URL. Recognized management views are bookmarkable, use the same mounted controller as existing in-app tabs, and support Back. A direct link requested under a non-management snapshot returns to the default view. A same-app route change cannot dismiss an open evaluation dialog or interrupt saving. Cold initialization, read scope, report export, form controls and persistence remain on their existing paths. The in-app tab strip remains available on mobile and when the desktop group is hidden, collapsed or filtered.

Acceptance: five links for management, none for personal/team, scoped route selection, Back without remount, modal preservation, and desktop/mobile fallback. Hosted checks must browse only and must not edit employee data or submit evaluations.
