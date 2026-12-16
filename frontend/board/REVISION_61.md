# Revision 61 — Export to Excel

- Adds Board options → More actions → Export board to Excel for ordinary active boards on the main table.
- Native dialog matches the supplied 520 × 468 px desktop reference, with responsive sizing, checkbox and switch styling, close and Export hover states, and expandable Learn more.
- The current signed board API is re-read, and identity, workspace, board access and route are checked before download. The workbook contains active items matching the title search, person and status filters captured when the dialog opens, plus supported board columns. No selected-row requirement, no archived records, no protected application boards, no sort/group display preference export. A limit of 2,000 matching records applies.
- Updates are disabled because BOARD_COL01_ITEM_READS_ENABLED is false; generic subitem export and email delivery are not wired. No claim of a 60-minute link or checked subitems in production. Hover styles for these controls are verified only in a capability-enabled isolated fixture, not enabled in production.
- Reuses the existing dependency-free OOXML ZIP writer; cells are literal strings, not formulas. No new dependencies or migrations.
- Tests: all 61 board acceptance tests passed; openpyxl parsed a test workbook; isolated Chromium desktop/mobile dimensions and hover colors passed. No full CRM build or live signed database tests performed.
- Apply over Revision 60. Overlay includes app.js; review/merge if local app.js has changed independently.
