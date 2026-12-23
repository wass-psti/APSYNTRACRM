# CP-TL-RICH-DESC-ALL-01 — deliver the shared item description editor

## What was wrong

CP-TL-UI-COHERENCE-02 (#1774) extended the Google-Docs-style item description
editor from Quotation to every document module, and that change is in `main`:
`renderTradeLinkDraftLineItem` returns the shared layout for `esi`, `packing`,
`delivery`, `po` and `quotation`, and the browser acceptance script asserts the
editor mounts for each of them.

It was nevertheless invisible in the product. Electronic Sales Invoice and
Packing List still showed the old side-by-side textarea while Quotation showed
the editor, because the module graph addresses its own modules through
hand-written `?v=` tags:

```
frontend/app.js                 → ./tradelink-draft-workspace.js?v=…cp-tl-rich-desc-01
frontend/tradelink-application.js → ./tradelink-draft-workspace.js?v=…cp-tl-rich-desc-01
frontend/app.js                 → ./tradelink-react-host.js?v=…
```

Cloudflare packaging stamps `h=<content hash>` on references in the HTML entry
pages only (`scripts/cloudflare-asset-versions.mjs`). An ES import specifier
inside a JavaScript module is not an entry-page reference, so it is never
stamped: an imported module is re-fetched only when its `?v=` tag changes.
`#1774` changed the bytes of `tradelink-draft-workspace.js` without changing
its address, so the edge and the browser kept serving the previous copy.
Quotation looked correct because its editor predates the cached version.

The same applies to the generated React host assets. The host loads
`generated/tradelink-react-host.{js,css}` at `REACT_HOST_VERSION`, which
carries the item strip styles and the application mark from #1774 and #1771;
that constant was not bumped in #1774 either.

## Change

No renderer, markup contract or domain logic is touched — the corrected code
was already merged. This release gives it a new address:

- `?v=` on `./tradelink-draft-workspace.js` in `frontend/app.js` and
  `frontend/tradelink-application.js`.
- `?v=` on `./tradelink-react-host.js` in `frontend/app.js`.
- `REACT_HOST_VERSION` in `frontend/tradelink-react-host.js`, which addresses
  the generated host JavaScript and stylesheet.

`frontend/tests/tradelink-approval-free-release-assets.test.mjs` is the
registry of module asset identities and is updated to this release, so the
bump is deliberate rather than incidental.

## Regression test

`frontend/tests/tradelink-rich-description-delivery.test.mjs` asserts both
halves together: that every module renders the shared editor, and that every
importer of that module — and the React host and its generated assets —
carries this release in its address. A future change to the renderer that
forgets the address fails here instead of shipping invisibly.

## Note on the packaging tests

The two `cloudflare-production-build` failures reported as pre-existing in
#1771 and #1774 were not repository failures. They come from a stale
`.cloudflare-build/` directory in the working tree: the suite's `before` hook
only packages when that directory is absent, so an old package is asserted
against current sources. After `rm -rf .cloudflare-build`, the whole suite is
green — 6290 pass, 1 skipped, 0 fail.

## Verification

- `node --experimental-strip-types --test frontend/tests/*.test.mjs` — 6290
  pass, 1 skipped, 0 fail.
- `node scripts/cp-tl-rich-description-browser.mjs` — PASS; the editor mounts
  and the description spans the row below the figures for every module.
- `node scripts/cp-tl-document-editor-layout-browser.mjs` — PASS, 48 layouts.
- `npm run check` — PASS.
- `node scripts/package-cloudflare-assets.mjs`, then checked the packaged
  output: `app.js` requests the workspace module at the new release,
  `REACT_HOST_VERSION` carries it, and `index.html` keeps its content stamp.

## Follow-up worth considering

This class of bug recurs whenever an imported module changes and its tag is
not bumped by hand, which is what the asset-version note in
`scripts/cloudflare-asset-versions.mjs` already says about entry pages. The
durable fix is to stamp import specifiers inside packaged JavaScript from the
imported file's content hash, the way entry-page references are stamped, and
retire the hand-written tags. That is a packaging-pipeline change and is left
out of this release deliberately.
