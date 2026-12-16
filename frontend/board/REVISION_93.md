# Revision 93 — Filter open state and And/Or selector

Apply over Revision 92.

- Opening Quick or Advanced filters alone no longer leaves the split button blue. Normal hover highlighting and the active-filter indicator/count are retained.
- New advanced filter rows use a custom 86 x 32 px And/Or selector on desktop with a blue open border, upward chevron, selected/hover states, keyboard navigation and Escape dismissal.
- The connector uses the existing group-wide AND/OR setting; new groups retain their existing semantics. Remove-filter controls remain available.
- No shared-view persistence, AI filtering, backend changes or database migrations.

Validation: 46 toolbar acceptance tests passed; isolated Chromium fixture verified neutral open state, active-filter highlight, custom operator selection, keyboard navigation, Escape and mobile popover bounds. Live authenticated CRM not tested.
