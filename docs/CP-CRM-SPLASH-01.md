# CP-CRM-SPLASH-01 — the one-line A

**Mark.** One stroke folded twice. Mint rises from the left foot, violet climbs to the
apex, blue lands. It keeps the previous logo's colours and rising crossbar, without
gradients, shadows or ribbon folds.

| Point (100-unit square) | x, y |
|---|---|
| Bar end | 69.4, 57 |
| Left foot | 18, 83 |
| Apex | 50, 17 |
| Right foot | 82, 83 |

Stroke 17, round caps. Violet `#7c4dff`, mint `#1fddb0`, blue `#1e8bff`, tile `#0b1230`.
Layer order: violet, mint, blue. `frontend/apsyntra-logo.svg` is the source of
`apsyntra-logo.webp`; if the geometry changes, change `initialization-core.css` too.

**Splash loop (3.2 s).** A dot draws the A (about 1 s), the A holds (about 1 s), the line
follows itself out, and the dot springs back to the start. Only `transform` and `opacity`
animate. The splash never delays readiness: it fades as soon as bootstrap finishes.

- Light and dark follow the saved theme, applied before first paint by `startup-theme.js`.
- The startup phase is always exposed to assistive technology and becomes visible after 5 s.
- Reduced motion shows the finished A, still, with the phase text.
- The fatal recovery panel behaves as before, with theme colours.
