# Revision 84 — Restore conditional coloring swatches

Revision 83 inserted CSS custom properties via inline style attributes. The CRM's existing CSP (`style-src-attr 'none'`) blocks these, leaving the trigger and palette transparent. Replace the inline attributes with allowlisted color data attributes and static stylesheet mappings. The same correction applies to conditional column-type icons.

The 36 existing palette entries, selected rule color, waterdrop hover icon, rule evaluation, selection events and priority ordering are retained. All 43 accepted rule colors (including existing default and legacy colors) have static mappings. No CSP relaxation, database change or app.js replacement.

Validation: targeted acceptance tests and isolated Chromium fixture with the original CRM CSP enabled. Before: 0/36 intended palette colors; after: 36/36. Selection, retained hover color, selected state on reopening, and Escape dismissal passed. Direct navigation and full live CRM deployment were not tested (browser navigation blocked in this environment).
