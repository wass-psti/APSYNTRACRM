# Revision 95 — Advanced filter group layout

Apply over Revision 94.

- Move the group-level And/Or selector outside the shaded nested group and align it with the top edge.
- Restore Where for the first nested rule; subsequent rules have an independent And/Or selector.
- Match the reference's indentation, 32 px fields, proportions, compact remove X and inner New filter action. Keep the root actions outside the group.
- Group-level operator combines the group with the accumulated preceding advanced expression, left to right. Within each group, the selected operator combines completed rules. Incomplete groups are ignored. Existing configurations without an outerJoin use AND; quick filters remain ANDed with the advanced expression. Removing the last root rule preserves a blank root and any nested groups.
- No app.js, backend, or database changes. Shared view saving remains unavailable.

Verification: 54 targeted Node tests across toolbar and Excel export modules passed against reconstructed earlier source plus Revision 95 changes. Isolated Chromium fixture confirmed group geometry (86 px outer selector, 170 px column and 225 px value at desktop), independent operator selection, add/remove, Escape and mobile bounds. Full authenticated CRM not tested. Mixed outer group operators are evaluated left to right as an explicit implementation choice, not verified Monday.com semantics.
