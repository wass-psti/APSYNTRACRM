# CP-MS-CRM-10C — Live Pricing Preview and All Items Projection

## Objective

Show calculated values in Material Sourcing **All Items** for complete current inputs even when the latest saved pricing version is missing or stale. Preserve the distinction between immutable saved pricing and an unsaved calculation preview.

## Implementation

- Replaces only `public.mrh_pricing_board_projection(uuid)`.
- Reuses `private.mrh_calculate_pricing_v1(jsonb)` (`mrh-pricing-v1`).
- Reuses the existing signed `public.mrh_read_forex_board_rates(uuid)` contract. Preview FX is the latest valid USD and EUR observation from the active FOREX board.
- Builds previews from current public Quantity/Source Type cells and current private Buying Price/Currency/Shipping/Ship Currency cells.
- Returns `previewStatus` and `previewCosts` separately from immutable saved `costs`.
- Keeps board totals saved-only. Preview values are never included in totals.
- Frontend renders saved values for current/partial saved rows; it renders preview values for stale/missing rows and labels them “live preview (not saved)”.
- If FOREX rates are unavailable or the existing FOREX board view check denies the read, previews are unavailable while saved pricing remains readable.

## Preservation

- No pricing history, FX snapshot, material source cell, manual selling price, or procurement record is written.
- No tables, columns, indexes, policies, grants, roles, or new RPC permissions are added.
- Existing board identity, membership checks, workspace checks, and signed FOREX read behavior are preserved.
- No duplicate calculator, browser-side arithmetic, provider request, training loop, gradient descent, or model-parameter update is introduced.

## Acceptance

- Stale saved rows with complete current inputs return a read-only preview.
- Unpriced rows with complete inputs return a read-only preview.
- Incomplete/invalid inputs return no fabricated costs.
- Current and partial saved calculations remain authoritative and unchanged.
- Preview FX uses independently selected latest USD and EUR FOREX board rates.
- Missing FOREX data suppresses only previews, not saved calculations.
- Board totals include current complete saved pricing only.
- Repeated projection reads do not change pricing-version or FX-snapshot counts.
- Frontend validates FX provenance, displays exact decimal strings, and clearly labels unsaved previews.
- Disposable PostgreSQL and frontend regression tests pass.
