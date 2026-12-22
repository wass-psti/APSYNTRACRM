# CP-TL-UI-COHERENCE-01 — TradeLink readability and layout coherence

Presentation-only refinement of the TradeLink document workspace. No route,
markup contract, signed action, approval semantic, persistence rule or finance
formula changes. The layer restyles elements the existing TradeLink layers
already render, and extends the current cascade rather than replacing it.

## Problem

The Create New workspace had accumulated several visual systems. Type sizes
ranged from 10px to 23px across labels, helper text, headings and table cells
with no shared scale; the editor stretched the full workspace width, so a
quotation's two-column form spread across ~1900px and the eye had to travel;
the module strip, drafting guide and jump bar each carried their own panel
weight; and the unfinished-documents list was a stack of undifferentiated text
rows with inline buttons.

## Change

1. **One typeface.** Plus Jakarta Sans, the Fund Tracker reference family,
   self-hosted and already in `frontend/assets/fonts`. `tradelink-react-host.js`
   appends `fund-tracker-fonts.css` the same way `fund-tracker-solid-host.js`
   does, guarded so the link is added once when both applications are open.
   The CRM shell applies `font-family: var(--aps-font-body) !important` to every
   element, so the layer rebinds `--aps-font-body` and `--aps-font-heading`
   inside `.tl-react-app-root` — the mechanism Fund Tracker uses. Nothing
   outside that subtree is affected and text stays readable in the CRM stack if
   the font file cannot load.
2. **One type scale.** Six tokens (`--tl-fs-xs` … `--tl-fs-xl`) replace the ad
   hoc sizes, with `font-variant-numeric: tabular-nums` so money and quantity
   columns align.
3. **Centred documents.** The editor column is measured at `--tl-measure`
   (1180px) and centred. `align-self: center` is used alongside
   `margin-inline: auto` so the module strip centres even though an earlier
   layer pins its margin at higher specificity.
4. **Colour that means something.** Each of the six document types carries a
   hue drawn from the shared semantic tokens (`--ref-accent`, `--ref-info`,
   `--ref-good`, `--ref-warn`, `--ref-title`), used for identity only: the
   document icon, the top-card rule, the active tab, the drafting-guide rule
   and the draft badge. Action buttons keep a single accent so Save never
   becomes amber in the Purchase Order module. All values resolve through
   `--ref-*`, so dark mode follows without a second palette.
5. **Less chrome.** One elevation level, quieter dividers, a sticky jump bar
   (static below 760px) and `scroll-margin-top` so a jumped-to section is not
   hidden behind it.

## Unfinished documents on this device

`frontend/tradelink/draft-recovery-ui.js` renders the same snapshots, sorted
newest first, as a list of cards: a document-type badge, the client name, the
document number when present, a relative timestamp with the absolute time as
its tooltip, the item-row count, and a primary Resume with a secondary Discard.
`data-action` and `data-id` attributes, the pending-save branch and the
"not verified as official saved documents" boundary statement are unchanged.
Every field shown already existed in the validated snapshot; no new value is
captured and the storage schema, scope and validation are untouched.

## Verification

- `node --experimental-strip-types --test frontend/tests/*.test.mjs` —
  6286 pass, 1 skipped, 0 fail.
- `node scripts/cp-tl-document-editor-layout-browser.mjs` — PASS, 48 editor
  layouts across four viewports, two themes and six modules.
- `node scripts/cp-tl-rich-description-browser.mjs` — PASS.
- `npm run check` — PASS.
- Rendered measurement at 1500px: editor column 1180px with equal 133px
  gutters; computed family `"Plus Jakarta Sans", Inter, …`; recovery cards and
  badges render in both themes with no page errors.
- `scripts/crm-button-alignment-browser.mjs` fails on a TimeTracker date pair
  both with and without this change; it is pre-existing and out of scope.
