# Revision 97 — Advanced filters shared logical selector and hover states
Apply over Revision 96.

- The first rule remains Where. The second rule is the sole editable And/Or selector for its rule set. Third and later rules display inherited plain And/Or labels.
- Root rules and each nested group retain independent internal operators. The external group operator is unchanged.
- Changing the operator updates existing and newly added rules, using the existing group-wide matching logic. Deleting a rule promotes the next available second row to editable selector.
- Explicit hover/focus styling for selector borders, chevrons, clear and root add/remove buttons. Revision 96 nested add/remove hover styling is retained.
- Existing remove controls are retained for usability.

Validation: 14 filter acceptance tests passed. Isolated Chromium fixture verified root and nested operator updates, external operator independence, promotion after removal, and hover border/chevron colors. Full authenticated integration untested.
