# CP-TL-VISIBILITY-03A — Explicit Per-Row Document Visibility

## Objective

Make the existing TradeLink document visibility state immediately identifiable in the All Documents repository without changing its underlying visibility contract.

## Implementation

- Add a manager-facing Visibility column to All Documents.
- Invalidate the complete browser module cache chain and React icon-host entry (index → app → TradeLink UI → application renderer → document repository, plus the React host and generated icon bundle) using the same release suffix.
- Render Visible or Hidden from the existing signed repository row's `hidden` boolean.
- Use the existing Lucide icon set: `eye` for Visible and `eye-off` for Hidden.
- Keep the column inside the existing horizontally scrollable table.
- Add matching light- and dark-theme badge treatments.
- Preserve the ordinary shared-member repository presentation.

## Scope preservation

- No database schema, migration, RPC, or stored-procedure changes.
- No role, grant, RLS, session, or authorization changes.
- No changes to shared visibility, hide/unhide, selection, pagination, filtering, workflow, revision, timestamps, or Board projection behavior.
- No new dependencies or generated React JavaScript bundle. The existing generated CSS bundle is regenerated from the ordered 91-file style manifest and committed alongside the stylesheet cache-version update; the existing build check verifies exact source-to-bundle parity.
- No gradient descent, backpropagation, model training, retraining, fine-tuning, or parameter-update execution paths.

## Measurable acceptance

1. Manager view displays a Visibility header and exactly one state pill for each row.
2. `hidden=false` displays Visible with Lucide Eye; `hidden=true` displays Hidden with Lucide EyeOff.
3. Shared workspace-member view continues to display the same shared records without manager-only visibility controls.
4. Existing bulk hide/unhide and selection behavior remains unchanged.
5. Light and dark themes retain readable contrast.
6. The existing responsive table scroll container remains the only horizontal overflow boundary.
7. Focused TradeLink tests, full frontend regression, typecheck, production build, and hosted Worker asset verification pass before closure.
