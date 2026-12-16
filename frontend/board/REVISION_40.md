# Revision 40 — collapsed skin color indicator

The collapsed skin color button now uses a fixed 30 × 30px grid-centered hit area and a non-shrinking 17 × 17px circular swatch. This prevents inherited menu-row sizing from compressing the swatch into an oblong. The existing six-color palette, tone selection and emoji grid are unchanged.

Verified with the supplied CRM bundled CSS and the actual Discussion picker JavaScript in isolated Chromium fixtures (1560×860, 390×780, 320×500, 260×400), using stub avatar helpers: the default yellow swatch and a selected alternative tone both measured 17 × 17px; the six-option palette opened and resetting to yellow worked. Live authenticated testing not performed.
