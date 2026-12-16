# Revision 73 — Sort by dropdowns

Based on Revision 72. Replaces the visible native Sort selectors with grouped, scrollable custom listboxes. The hidden native values remain opted out of the global select enhancer and dispatch the existing sort change events; the sort algorithm and authorization are unchanged.

- Blue open border, up/down chevron, independent hover highlight, colored type icons, light-blue selected row, gray hover, and viewport-aware list height.
- Item columns are the existing authorized sortable columns (not hardcoded example names). Subitem columns is labeled unavailable; the backend does not expose generic subitem sorting. Actual numeric columns retain numeric type icons; formula icons are not fabricated for numeric data.
- Ascending and Descending use separate directional icons. A Clear sort option appears after a column is selected to preserve the prior reset functionality.
- Outside click, nested Escape handling, arrow keys, Home/End and Enter/Space via buttons. Existing toolbar exclusivity remains.
- No database migrations or dependencies. Saved views and multiple sort rules remain disabled.

Verification: 16 targeted Node tests passed, syntax checks passed, isolated Chromium desktop/mobile fixture with actual CRM CSS and global select enhancer passed. Browser fixture simulated downstream change handling rather than a live authenticated board. Full app build/live CRM not verified.

Apply overlay over Revision 72. Back up and review independent changes to frontend/app.js before replacing. Hard refresh after updating.
