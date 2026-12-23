# Project Leads sidebar navigation

The CRM sidebar mirrors the signed Project Leads menu in its existing Workspace, Commercial, Delivery, Insights, People, and Administration groups. The app name still opens All leads at `#/project-leads`. Each other accessible workspace has a bookmarkable route. Filters, lead and client detail, record actions, and record-level tabs remain inside Project Leads.

- Project Leads itself provides the sidebar projection from the same capability flags and roles already used by its internal navigation. Unavailable destinations are non-interactive. A direct URL for an unavailable destination returns to All leads after the signed capability check.
- The shell keeps the native host mounted as users switch subsections. Back and Forward restore the corresponding workspace. Open modal workspaces are not dismissed by same-app routing; edited inline forms require confirmation before navigation.
- The original menu remains available on smaller screens or whenever the CRM sidebar or app group is collapsed or filtered.

Acceptance: verify all enabled destinations, the viewer projection, direct links and history, draft protection, four browser widths, and zero production writes. No changes to records, roles, service contracts, or storage.
