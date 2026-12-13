# WorkTracer Portal sidebar navigation

Tasks, Team Insights, and Employee Setup are existing top-level views. Their
links now share the WorkTracer Portal sidebar group. The original Tasks URL
and Global Search launch route remain valid, with new dedicated URLs for
Insights and Setup. The signed Work Management route checks still run before
selecting a view.

The mounted WorkTracer controller is reused across views. Filters and local
drafts stay in the current instance, and an open editor or active operation
prevents a same-app view switch. Employee Setup subtabs, task actions, role
checks, and data sources stay inside the app. The in-content tabs stay
available on mobile and when the desktop group or Applications section is
closed or filtered by search.

Qualification: direct links, one selected child, Back/Forward without a
remount, preserved active task draft, fallback at four widths, and read-only
hosted navigation. No database, role, workspace, or dependency changes.
