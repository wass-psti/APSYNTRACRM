# Revision 74 — Sort row selected-state controls

This revision refines the Sort by panel so it matches the additional selected-state references more closely.

## Included
- Inline clear **X** inside the selected column field.
- External remove-rule **X** to the right of the direction field.
- `Save to this view` button shown once a column is selected.
- `+ New sort` button shown once a column is selected.
- Hover styling for the inline and external clear buttons.
- Wiring for both clear/remove actions to reset the current sort while keeping the sort panel available.

## Notes
- `Save to this view` and `+ New sort` are visual/UI affordances only in this revision and remain non-persistent.
- Existing single-rule sorting behavior is preserved.
