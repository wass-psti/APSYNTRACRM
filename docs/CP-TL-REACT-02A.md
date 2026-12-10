# CP-TL-REACT-02A — React-powered TradeLink workspace

## Objective

Deliver a visibly reworked TradeLink application whose portal and document editors are rendered and reconciled by a persistent React 19 root. This builds on the accepted CP-TL-REBUILD-01 redesign and does not repeat PR #62.

## Implementation

- Add dedicated TradeLink React application, document-form, form-section and editor components.
- Render the existing TradeLink portal markup as React elements. Existing signed data clients, route contracts, delegated actions, draft validation, pricing calculations, document persistence, reviewer workflow and attachment operations remain the source of business behavior.
- Keep one React root mounted while the user stays in the same signed account and workspace. Reconcile updates in place rather than destroying and recreating the root.
- Preserve form values, stable line-item identity, focused controls, text selection, open terms and scroll positions across shell refreshes.
- Route line-item add, move and remove operations through immutable draft state and React reconciliation; do not mutate React-owned rows directly. Keep tab-motion listeners idempotent across shell refreshes.
- Re-key the editor when its module, selected document or revision changes; re-mount when the signed user or workspace changes.
- Use a responsive two-column editor on desktop and a single-column layout on narrow screens. Document, client, items, totals, notes, terms and approval sections become distinct, consistently spaced work areas.
- Bundle React and React DOM into a single versioned Cloudflare asset with a companion stylesheet. No runtime CDN dependency or additional package is introduced.
- Retain the existing HTML renderer as a bounded fallback if the React bundle or stylesheet cannot load.

## Compatibility boundary

No new database tables, migrations, RPCs, credentials, permission rules or approval gates are introduced. Existing server-side signed TradeLink operations remain unchanged. The implementation does not add model training, gradient descent, backpropagation, fine-tuning or weight-update procedures.

## Acceptance criteria

1. The hosted TradeLink portal reports data-tl-renderer="react" and is rendered under a persistent React root.
2. The six existing document types (ESI, Packing List, Delivery Receipt, Payment AR, Quotation and PO) render through the React document editor.
3. A same-document update reconciles existing DOM nodes and preserves unsaved input and textarea values, focus, selection, open terms and line-item identity. All existing multiline fields remain editable across all six document types.
4. Changing the selected document or revision reinitializes its editor; changing signed user or workspace disposes the prior root.
5. Desktop layout uses two columns; mobile layout uses one column with no horizontal overflow.
6. Existing delegated TradeLink actions continue to receive click, input, change, submit and drag events.
7. React source and production bundle checks pass; React imports are bundled, code splitting is disabled, and generated CSS is included in Cloudflare packaging.
8. Existing TradeLink business, persistence, review and document repository regression tests remain passing.
9. The fallback remains available if the bundle fails; no training or optimization loop is added.

## Delivery

Build and validation run through the repository's existing GitHub Actions and Cloudflare packaging workflow. Production deployment remains the normal main-branch release path.
