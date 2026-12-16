# Revision 75 — Selected Sort row alignment

Apply on top of Revision 74. The inline clear button is now a sibling of the dropdown trigger, avoiding invalid nested buttons and browser reparenting. The control is positioned within the selected column field, with independent hover/focus and existing delegated clear action. Adjusted the selected-row column/direction width ratio to 1.17:1, preserved 32px control heights and 8px gaps, and aligned both X icons. Column labels continue to come from actual board metadata.

Verification: 12 targeted Node tests passed; isolated Chromium fixtures at 900px and 390px verified geometry, hover, clear, reselection and removal using simulated app state updates. Direct fixture navigation was blocked; tests used embedded markup and styles instead. Live CRM not tested. No backend, app.js, or database changes. Existing Save to this view and New sort buttons remain visual-only from Revision 74.
