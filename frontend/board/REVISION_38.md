# Revision 38 — Fixed six-column emoji layout

- Removed adaptive multi-column spanning. Every emoji occupies exactly one equal-width cell, with 32px row height, 4px gutters and 6px horizontal grid margins. At the normal popup width this produces approximately 37px-wide cells and 36px vertical pitch, close to the supplied reference; narrow viewports shrink all columns equally.
- Intrinsic glyph measurements now scale wide fallback sequences within their own cells. No glyph can displace adjacent emoji or alter row height.
- Retains the 1,812-entry catalog, flag ordering, search, hover previews, skin tones and insertion behavior.
- Validation: 41 targeted Node regression tests and installation/export checks passed in the local CRM fixture. Chromium geometry checks for 1,819 displayed tiles passed at 1560×860, 390×780, 320×500 and 260×400. Oversized fallback sequences fit one cell at three viewport widths. Live authenticated Windows CRM rendering is not tested; native emoji appearance depends on font support, and unusually wide fallback sequences may appear smaller.
- No backend, database, permissions or dependency changes.
