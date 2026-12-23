# CP-FT-TYPE-31 — the FuelTrans Support typefaces

## Problem

The CRM port of FuelTrans Support did not look like the Monday original, and the
reason was not styling — it was that **the font was named but never loaded**.

`frontend/fueltrans/styles.css` already declared:

```css
--font-body: Inter, system-ui, sans-serif
```

but no `@font-face` and no webfont link exists anywhere in `frontend/`, so every
screen silently fell through to `system-ui`: Segoe UI on Windows, San Francisco
on macOS, something else again on Linux. Different metrics, different colour,
different rhythm — on every page.

## What the original actually uses

Not Roboto. From the Monday source, `src/generated/theme-tokens.css:1`:

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700
             &family=JetBrains+Mono:wght@400;500&display=swap');
--font-heading: 'Inter', system-ui, sans-serif;
--font-body:    'Inter', system-ui, sans-serif;
```

**Inter** 400/500/600/700, with **JetBrains Mono** 400/500 for ticket identifiers
and remote-access values. The single `Roboto` string in the original
(`buildReportPdfDefinition.js:26`) is pdfmake's built-in PDF font and has nothing
to do with the interface.

## Change

Both families are now self-hosted and loaded.

- `frontend/fueltrans/fonts/*.woff2` — six files, latin subset, 148 KB total,
  from `@fontsource/inter@5.1.0` and `@fontsource/jetbrains-mono@5.1.1`.
- `frontend/fueltrans/typography31.css` — the six `@font-face` rules, nothing else.
- `frontend/fueltrans/document-fonts31.js` — links that stylesheet into the document.
- `frontend/fueltrans-native.js` — calls it on mount.
- `frontend/fueltrans/styles.css` — adds `--font-heading` and `--font-mono`
  alongside the existing `--font-body`; `h1, h2, h3` follow the heading token.
- `frontend/fueltrans/queue-reference26.css` — the two hard-coded JetBrains Mono
  stacks now read `var(--font-mono)`.

### Self-hosted, not fetched from Google

This matches how the repository already ships Barlow for Project Leads
(`frontend/apps/ProjectLeads/fonts/`, same Fontsource naming). No third-party
request at render time, no external CDN in the critical path, exact versions
pinned in the tree — and it satisfies the standard's "pin dependencies".

### The shadow-root problem

The portal mounts into a shadow root, and **`@font-face` inside a shadow tree is
ignored**: font faces resolve against the document's font set, not the shadow
tree's. A stylesheet linked into the shadow root can *use* a family but cannot
*define* one. Dropping `typography31.css` in alongside the other eight
stylesheets would have loaded nothing at all, silently.

So `document-fonts31.js` links it from `document.head` while every other FuelTrans
stylesheet stays scoped to the shadow root. The file declares font faces only —
no selectors, no custom properties — so it cannot restyle the surrounding CRM.
Registration is idempotent by element id, so remounts and two portals on one page
share one link.

## Verified in a real browser

Headless Chrome, serving the real files, performing exactly what the mount does —
faces registered on the document, consumed from inside a shadow root:

| | |
|---|---|
| `document.fonts.check("700 40px Inter")` | **true** |
| `document.fonts.check("400 40px 'JetBrains Mono'")` | **true** |
| "Create New Ticket" in Inter 700 | 359.0 px |
| same string in `sans-serif` | 343.9 px |
| same string in `serif` | 317.7 px |
| "FT-00042" in JetBrains Mono | 156.3 px |

Distinct widths prove the faces are applied, not merely loaded. A screenshot
confirms the letterforms match the recording.

## If you want Roboto instead

One token and a file swap: replace the `.woff2` files, the six `@font-face`
family names in `typography31.css`, and the three `--font-*` values in
`styles.css`. Nothing else references a family name directly.

## Tests

`frontend/tests/fueltrans-typography31.test.mjs` — 9 cases: all six weights
declared with `font-display: swap` and woff2; every referenced file exists, is
over 5 KB and carries the `wOF2` signature; the stylesheet contains no rule other
than `@font-face`, so it cannot leak styles to the host page; registration targets
the document; repeated mounts share one link; a missing document or href is a
no-op; the mount wires it up and does not also append it to the shadow root; the
three tokens resolve to the original families; and no FuelTrans stylesheet reaches
a font CDN at render time.
