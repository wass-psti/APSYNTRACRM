# CP-CRM-UNIFIED-VISIBILITY-01B — VIS-01 FuelTrack+ Shared Request Summary

## Status

Implementation candidate only. The SQL remains under `supabase/migration-candidates/`; it is not an applied production migration. No production data, roles, grants, or schema have been changed.

## Existing audience reused

The proposed signed reader reuses `fueltrack_v3_guard(board_id, false, false)`. That existing guard requires an authenticated account, current workspace, existing FuelTrack+ module access, an `Admin` or `User` application role, the active canonical FuelTrack+ board, and existing board-view access.

No membership, role, workspace, board, or action permission is created or widened by this code.

## Proposed shared summary field allowlist

Each shared request row contains exactly:

- `id`
- `kind`
- `state`
- `revision`
- `requestor_name` (sanitized profile display name; never email)
- `created_at`
- `updated_at`
- `is_mine`

Shared aggregates contain total and per-status counts. The response also provides a personal `myRows` and `mySummary` projection for the explicit My Requests view.

## Explicit exclusions

The shared projection does not return vehicle plate, owner, origin, destination, odometer, distance, purpose, container responsible person/count, actual amount, liters, receipt number, receipt metadata, file IDs, storage paths, requester UUID, email, or audit/decision details.

The existing full read and action RPCs remain unchanged. The frontend merges the shared summary with only those full rows already returned by the existing signed read. Non-owner rows are marked `summary_only` and have empty detail objects. Existing owners and administrators retain the detail fields already authorized to them.

The shared register uses a stable `FT-` reference derived from the record ID so the same row is labeled consistently across accounts. The All Requests search uses shared summary fields for summary-only peer rows and only the existing authorized detail fields for full rows. My Requests remains a personal filter and may search the user's existing own-record details. The dashboard uses shared request-status counts while retaining each role's existing financial summary scope (ordinary users retain their own financial totals; administrators retain their existing workspace totals). Analytics, exports, activity/audit and receipt surfaces continue using their existing signed contracts and audience rules; this change does not widen those surfaces.

## Verification

The disposable PostgreSQL 17 acceptance suite checks:

- Same stable shared IDs and counts for an admin, creator, and non-creator with matching workspace/board access.
- Personal My Requests rows and counts.
- Exact row field allowlist and email/financial/receipt exclusions.
- Existing full-read ID sets remain unchanged.
- Existing peer approval, refueling, completion, and receipt guards still deny the ordinary non-creator.
- Wrong-board, out-of-workspace, signed-out, and invalid page-size denials.
- Stable latest-first bounded response and explicit partial-result flags.

Frontend checks cover signed summary validation, full/detail merging, scope filtering, stable references, shared-only search fields, and the React host build.

## Production release gate

The new shared audience and exact field allowlist above must be approved before this candidate is copied into `supabase/migrations/` and applied to production. A separate ordinary employee signed session is also required to certify the real production readback. The currently connected GM/admin session alone cannot certify cross-account parity.
