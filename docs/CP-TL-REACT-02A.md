# CP-TL-REACT-02A — React TradeLink shell and Quotation workspace

## Objective

Make the actual TradeLink application render through a React 19 root while preserving the accepted reference-led design from PR #62 and the existing signed business operations.

This package builds from the current public `main`. It does not repeat PR #62 or merge the divergent PRs #1330 and #1336.

## Delivered scope

- Add a standalone, bundled React host for the TradeLink application.
- Mount the complete TradeLink portal markup through React elements instead of assigning the application markup directly to the main page root.
- Add explicit React application-shell and document-editor component boundaries.
- Mark the active renderer with `data-tl-renderer="react"` and identify the Quotation editor with `data-tl-react-component="quotation-editor"`.
- Rework the Quotation editor into a responsive card layout: Document Information and Client Information side by side on desktop; full-width Items, Totals and Approval sections; Notes and Terms in adjacent cards.
- Retain the current TradeLink renderer as the source of the document field contract and the legacy fallback if the React asset fails to load.
- Retain the existing delegated click, input, change and submit handlers, pricing calculations, line-item ordering, validation, recovery, save, revision and approval operations.
- Preserve active field focus, text selection, open Terms details and relevant scroll positions when a React snapshot is refreshed.
- Stabilize blank local line-item identifiers so an unchanged draft does not trigger unnecessary React remounts.
- Build and package the generated React JavaScript and CSS assets for Cloudflare.
- Add focused lifecycle tests and a Chromium browser acceptance harness.

## Compatibility design

TradeLink currently performs some direct DOM updates for line-item add/remove/reorder, local totals, status messages and recovery feedback. React must not reconcile a stale virtual tree against those external mutations.

For this first migration slice, a changed application snapshot is therefore mounted as a fresh React tree. The existing application state remains authoritative, and focus, selection, details-open state and scroll positions are restored. Unchanged snapshots do not remount.

This is a deliberate migration bridge, not a claim that all TradeLink business logic has already moved into React state. Subsequent packages can migrate individual workspaces to native stateful React components and remove the bridge incrementally.

## Boundaries

- No database migration or production data mutation.
- No new roles, grants, RLS policies or authorization changes.
- No document numbering, revision, approval or persistence contract changes.
- No new runtime dependency; reuse the repository's pinned React 19 and React DOM 19 packages.
- No training, retraining, fine-tuning, gradient descent, backpropagation or model-parameter update code or dependencies.

## Acceptance criteria

1. The hosted TradeLink route mounts one React root and exposes the React renderer marker.
2. The Quotation editor is rendered within a React document-editor component.
3. All seven primary Quotation sections render: Document, Client, Items, Totals, Notes, Terms and Approval.
4. Existing native delegated input and click events bubble from React-rendered controls to the TradeLink application handlers.
5. Updated snapshots preserve the current Quotation field value and focus.
6. Desktop Quotation layout uses two columns; mobile layout uses one column.
7. No horizontal overflow at 390px, 768px or 1440px.
8. React JavaScript and CSS are included in the Cloudflare runtime package.
9. Existing TradeLink regression tests and the full frontend validation workflow pass.
10. The public repository and existing runtime architecture remain unchanged outside this scope.

## Next package

**CP-TL-REACT-02B — Native React All Documents and Six-Module Workspaces**

Migrate the All Documents workspace and the remaining five document editors into typed React components, move their local UI state into React, and progressively remove the markup adapter without changing existing service contracts.
