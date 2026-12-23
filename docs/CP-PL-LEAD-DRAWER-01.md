# Project Leads detail drawer modernization

The previous drawer stretched its field rows around nested client pickers, inherited ordinary input sizing for assignee checkboxes, and put twelve workspaces on a horizontally scrolling strip. The drawer now has a fixed heading, a single scrolling body, sticky workspace navigation, and readable lead identity, stage, and checklist information. On phones, a native section picker replaces the wide button grid and the drawer fills the viewport.

The overview groups identity, client and site, scope, schedule and priority. Stage and assignee controls remain distinct. The assignee filter is local only; it does not change selections or submit a form. Existing availability and unsaved-change rules apply to both navigation formats.

The redesign reuses the bundled React, native dialog and form controls, shared CRM theme tokens, and pinned Lucide icons. It adds no library, schema, permission, or RPC changes. The affected styles are scoped to the Project Leads detail drawer. On desktop, the width is capped at 1,060 px; on tablets and phones it uses the available viewport. Motion honors reduced-motion preferences.

Acceptance includes desktop, tablet and phone widths in both themes; readable controls without horizontal clipping; accessible dismissal and focus return; section navigation and draft protection; and existing intake, assignment, stage, revision, engineering, and read-only behavior.
