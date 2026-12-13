# CP-CRM-UNIFIED-VISIBILITY-01B — VIS-01 FuelTrack+ Shared Summary

## Status

**M5 APPROVED — M6 IN PROGRESS.** PR #1502 contains the owner-approved audience and exact shared field allowlist. The candidate SQL is promoted in this branch as `supabase/migrations/20261213101123_cp_crm_unified_visibility_vis01_fueltrack_shared_summary.sql`. It was applied exactly once to production as migration version 20261213101123; Worker deployment and hosted acceptance are tracked separately. The existing full read, mutation RPCs, receipt permissions and role mapping remain unchanged.

**Owner approval (2026-12-13):** Existing authenticated FuelTrack+ Admin and User accounts that already pass the current workspace, module, canonical-board and board-view checks. The approved summary fields are Request ID, Request type (Vehicle or Container), Status, Revision, Requestor display name (never email), Created/Updated timestamps and Is mine. Non-owner summaries exclude financial amounts, detailed vehicle/container data, receipts/attachments, requester UUIDs, email addresses and audit/decision details.

## Confirmed production behavior

The current production function `public.fueltrack_v3_read(uuid,integer)` returns full request details and its summary counts under:

```sql
where r.workspace_id = v_ws
  and r.board_id = p_board_id
  and (v_admin or r.requested_by = v_user)
```

The Admin sees the full board population. An ordinary User sees only records they created, and the aggregate counts are filtered by the same ownership condition. This confirms the VIS-01 gap remains in the current production contract.

## Approved shared contract

A separate function, `public.fueltrack_v3_shared_summary_read(uuid,integer)`, is introduced in:

`supabase/migration-candidates/cp-crm-unified-visibility-vis01-fueltrack-shared-summary.sql`

It calls the existing `fueltrack_v3_guard(p_board_id,false,false)` and `module_role_for('fueltrack-plus', auth.uid())`. It does not change the existing guard, role mapping, table grants, RLS, full read, or any action RPC.

### Exact approved fields for shared readers

| Field | Purpose |
|---|---|
| `id` | Stable request identity |
| `kind` | Vehicle or container request type |
| `state` | Existing request state |
| `revision` | Current revision for stable reconciliation |
| `requestor_name` | `profiles.display_name` only; falls back to `Member`, never email |
| `created_at`, `updated_at` | List ordering and freshness context |
| `is_mine` | Allows the same shared population to retain a personal view |

The response includes separate shared and personal counts for total, submitted, approved, rejected, refueling done and completed, plus `hasMore`, `hasMoreMine` and a maximum page size of 200.

**Explicitly excluded:** `details`, `requested_by`, board item IDs, actual amount, fuel liters, receipt number, receipt contents, attachment metadata, approval/decision metadata and other protected financial fields.

### Approved audience

Existing FuelTrack `Admin` and `User` module roles that pass the current FuelTrack guard for the exact board and current workspace. No access-only grant is converted into a role, and no other workspace or board is included.

This implements the user's requested shared request visibility for existing FuelTrack Admin/User readers, limited to request ID, type, status, revision, display name and timestamps. It does not grant new module roles or action permissions. Production activation remains pending final CI, production migration application, signed Admin/creator/non-creator comparison, responsive/session acceptance and Worker reconciliation.

## Frontend reconciliation

- `frontend/fueltrack-v3-domain-client.js`: adds a signed, bounded shared-summary reader with response validation.
- `frontend/fueltrack-v3-backend-projections.js`: validates the exact summary allowlist and merges only full rows already returned by the existing owner/Admin read. Rows without an authorized full record remain `summary_only` with empty details.
- `frontend/app.js`: uses one shared/personal readback helper for dashboard, register, Global Search, post-submit and post-mutation refresh; falls back to the existing signed personal/Admin read if the new RPC is not yet available; blocks actions and receipt attachment for summary-only rows.
- `frontend/fueltrack-v3-signed-views.js`: provides All Requests and My Requests, uses shared status counts, and keeps User financial analytics personal.
- `frontend/apps/FuelTrack/ui/components/FuelTrackRequests.tsx`: exposes explicit All Requests/My Requests controls and summary-only details while retaining the shared React Input component from the merged UI foundation.
- `frontend/apps/FuelTrack/ui/components/FuelTrackDashboard.tsx`: uses shared request status counts while labeling User financial metrics as personal.
- `frontend/fueltrack-v3-signed-preflight.js`: verifies shared-summary scope and wrong-board denial before the signed view is treated as ready.
- `frontend/data.js`: classifies the new RPC as read-only so it does not invalidate board caches as a mutation.

The Requests view uses only the shared allowlist for All Requests search. My Requests may search the user's already-authorized full details. Dashboard status counts are shared; User financial totals remain personal. Until the candidate migration is activated, existing signed reads remain available and User views fall back to My Requests. The existing Admin-only Activity view and current analytics/export scope remain unchanged.

## Tests and evidence

### Added disposable SQL contract

`sql/tests/fueltrack-v3-shared-summary-acceptance.sql` creates a synthetic peer request in the disposable PostgreSQL 17 fixture and compares the Admin, creator and non-creator summary ID sets. It also compares each existing full read to its corresponding personal summary IDs.

The test checks:
- Exact shared ID equality across Admin, creator and peer.
- My Requests isolation.
- Exact eight-field summary allowlist and no email-shaped values.
- No request details, requester UUID, financial values or receipt fields.
- Stable latest-first limit and explicit `hasMore`.
- Wrong-board, foreign-workspace and signed-out denial.
- Existing approve, refuel, complete, receipt-read and receipt-prepare restrictions.

The disposable script applies the candidate only to its temporary PostgreSQL 17 database and reapplies it to test idempotency. It does not use production credentials or records.

### Added frontend regression coverage

- Domain client response and limit validation.
- Shared/full projection merge and summary-only field rejection.
- All Requests vs My Requests filtering and private-detail search separation.
- Signed preflight shared-scope and wrong-board denial.
- Global Search shared snapshot and requester-name search.
- Read-only cache classification.
- Existing employee and native-app signed acceptance RPC inventories.

### Not yet verified

- GitHub Actions completion for the latest candidate commit.
- Real signed Admin, creator and non-creator comparison.
- Separate-browser profile convergence.
- Production deployment and hosted readback.

The selected browser tab must still be checked for an authenticated FuelTrack Admin, creator and non-creator session before signed acceptance; a GM/admin browser alone cannot establish cross-account parity.

## Regression boundaries

- Existing `fueltrack_v3_read`, `fueltrack_v3_decide`, `fueltrack_v3_mark_refueled`, `fueltrack_v3_complete`, `fueltrack_v3_receipt_read` and `fueltrack_v3_receipt_prepare` are unchanged.
- No production records, roles, table grants, RLS policies, migration ledger or deployment were changed.
- The shared page is still bounded at 200 and exposes a partial-results flag. Stable cursor pagination is not included here; Fund Tracker completeness is VIS-02 and query-first Global Search is VIS-03.
- Cross-account notification delivery is not proven here; that is VIS-05.

## Required signed acceptance before production

Use three separate signed browser profiles with the same workspace and FuelTrack board:

1. A verified FuelTrack Admin.
2. A standard FuelTrack User who created at least one synthetic request.
3. A standard FuelTrack User who did not create that request.

With identical filters, sort and page coverage:
- Compare stable shared summary IDs and totals across all three profiles.
- Confirm My Requests returns only each profile's own IDs.
- Confirm a non-creator can open the shared summary but cannot read peer receipt details or perform approval/refueling/completion actions.
- Confirm Admin and creator retain their existing authorized full-detail view.
- Record the exact account role, board, workspace, filters, result IDs, counts and elapsed time.

After these checks, the migration can be promoted into `supabase/migrations/` and applied through the approved production release process. This is a separate production database change; merging the application code does not itself activate the shared reader.
