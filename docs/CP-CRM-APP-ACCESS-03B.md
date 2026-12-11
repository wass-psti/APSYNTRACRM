# CP-CRM-APP-ACCESS-03B — Authoritative Application Access

## Access model

The six Work Management applications use the existing `apsyntra_workspace_module_roles` membership table. A missing application row means inherited access is enabled, preserving existing effective access. A persisted `access-only` row with `enabled=false` is an explicit revocation; regrant updates that same row.

The integration is intentionally separate from each application's operational role model. It does not create administrator, approver, moderator, manager, department, or conversation memberships. Existing application-specific roles and privileges remain unchanged.

## Signed service contracts

- `apsyntra_auxiliary_access_snapshot_v1(workspace_id)`: CRM-admin-scoped readback for all active Work Management members and six application IDs.
- `apsyntra_auxiliary_access_set_v1(workspace_id, target_user_id, module_id, enabled, expected_updated_at)`: thin adapter over `apsyntra_role_manage_user_access`; uses its scope checks, protected-identity handling, compare-and-swap revision, transaction and audit.
- `apsyntra_auxiliary_access_my_v1()`: self-only access projection used to populate the signed workspace context and sidebar.

The generic role-management service stores these six records in the existing workspace-scoped membership table. The database constraint permits only the `access-only` role for these application IDs.

## Rollout

1. Merge this backend PR after its disposable PostgreSQL workflow passes.
2. Apply migration `20261211120000_cp_crm_app_access_03b_authoritative_access.sql` once and verify the three signed RPCs and table constraints.
3. Merge PR #1471 and its React Role Configuration integration.
4. Verify the coordinated Cloudflare Worker deployment and complete signed operational acceptance for all 19 navigation choices.

## Verification

The disposable acceptance covers inherited access, individual revoke, selective bulk-style revoke, regrant, stale revision rejection, signed audit receipts, self readback persistence, protected bootstrap identities, multi-workspace targets, access-only role enforcement, and unchanged workspace/global/application-specific memberships. It runs entirely against an isolated PostgreSQL instance.
