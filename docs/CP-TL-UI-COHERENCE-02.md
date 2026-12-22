# CP-TL-UI-COHERENCE-02 — Item editors, alignment and the portal mark

Follow-up to CP-TL-UI-COHERENCE-01, from review of the running workspace.
Presentation only: no route, signed action, approval semantic, persistence
rule or finance formula changes. Field names, required flags, hidden states
and `data-*` hooks are the ones each document module already used.

## 1. One item editor for all six modules

The formatting editor was built for Quotation only; the other five modules
kept a two-row plain textarea. `renderQuotationLineItem` is now
`renderRichLineItem` and serves every module, so an item description is a
Word-like editor everywhere, under a figures strip that carries whichever
fields that module has:

| Module | Strip |
| --- | --- |
| Quotation, Electronic SI, PO | quantity, unit price, line total |
| Packing List | quantity, unit |
| Delivery Receipt | quantity, unit price (hidden unless Include Pricing), unit, serial no. (hidden when priced), line total (hidden unless priced) |

Notes keep their hidden quantity, their hidden unit, and — outside the
physical modules — their hidden unit price, exactly as before. The textarea
remains the submitted field; the React host mounts the editor beside it and
the plain field stays usable if that host is missing. The duplicate renderer
the generic path used is removed rather than left unreachable.

## 2. Section headings sit inside their panel

A `<legend>` is painted in the fieldset's border unless it is disqualified as
the rendered legend, which is why "Items" and "Form of Payment" straddled the
panel edge. Floating the legend disqualifies it, so the heading joins the
normal flow with the same rule beneath it as every other section heading; the
element after it clears the float.

## 3. Totals figures keep their own lane

Amounts are right-aligned with a reserved minimum column and a gutter, so no
figure meets the card edge. The discount row's output had a fixed 124px track
and clipped long amounts; it now grows with its content. That row is an inset
band, so it is pulled out by its own padding and its figure column lines up
with the plain rows above and below. Measured at 1500px and 1100px with
`97,546,281,934.56 PHP` in every slot: nothing clipped, 19–22px to the edge.

## 4. The portal action bar is centred

The bar sat hard right. The topbar is a three-column grid — brand, bar,
spacer — so the bar centres in the portal and collapses to a stacked, centred
layout below 1100px. `tradelink-portal-visual.css` pins the bar to a
space-between flex row at a higher specificity, so these rules match its
selector shape to take precedence rather than using `!important`.

## 5. TradeLink has its own mark

The portal used the generic Lucide chain glyph as a stand-in, from a `▦`
placeholder in the markup. `frontend/react/ui/TradeLinkMark.tsx` is original
artwork following the APSYNTRA winged roundel: stepped wing bars sweeping out
from a ring, with two interlocking links at the centre. Geometry only, drawn
in `currentColor`, so it themes with the rest of the portal.

## Verification

- `node --experimental-strip-types --test frontend/tests/*.test.mjs` — 6285
  pass, 1 skipped. The two `cloudflare-production-build` failures are
  pre-existing on a clean tree (they need a full packaging build).
- `node scripts/cp-tl-document-editor-layout-browser.mjs` — PASS, 48 editor
  layouts across four viewports, two themes and six modules.
- `node scripts/cp-tl-rich-description-browser.mjs` — PASS, extended to assert
  the editor mounts for every module and that the description spans the row
  below the figures.
- `frontend/tests/tradelink-rich-description.test.mjs` — the scope assertion
  now expects the shared layout, with a new case covering per-module fields,
  required flags and hidden states.
- `npm run check` and `npx tsc --noEmit` — PASS.
- Rendered in both themes for all six modules with no page errors.
