# Revision 79 — Zero selected count styling

Based on Revision 78. In Hide / Display columns and Search options / Choose columns to search, the selected count becomes red when no individual column is checked, returning to its existing muted color when at least one is checked. The All columns label is unchanged. Light mode uses #D83A52 and dark mode uses #FF7187. The CSS reads the individual checkboxes rather than the group checkbox to avoid treating partial selection as zero.

CSS-only change; no application logic, storage, or migrations changed. The separate proposed Save to this view functionality is not included.

Validation: 22 targeted Node tests passed; isolated Chromium checks of both panels with actual renderers and CSS verified zero, positive, and dark-mode zero selection. Live CRM integration not tested.
