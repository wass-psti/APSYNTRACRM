# CP-CRM-APP-ACCESS-03B — Unified Application-Entry Access

## Scope

Provide unified application-entry access management for these six Work Management applications:

1. FM1 Ticketing — `fm1-ticketing`
2. Paseo de Lomboy — `paseo-de-lomboy`
3. Chatroom — `chatroom`
4. WorkTracer Portal — `daily-department-activity`
5. IntraCom Portal — `intracom`
6. WASS/PSTI Inventory — `inventory`

## Access and operational-role separation

Application entry is not an operational role. A grant does not add a user as an administrator, manager, approver, moderator, domain member, or venue administrator.

The implementation reuses `public.apsyntra_workspace_module_roles` with the `access-only` marker for these six application IDs. The database check constraint permits only `access-only` for the six new IDs. Existing module-role assignments and the `apsyntra_role_manage_user_access` service remain unchanged.

Access-only records are excluded from:

- `apsyntra_role_scoped_six_snapshot`
- `apsyntra_scoped_module_role`
- `wm_auth_access_context.assignments`

The signed context exposes a separate `auxiliary_application_access` map. Its revision advances when an explicit application-entry assignment changes.

## Effective-access behavior

- No explicit access row means inherited access remains enabled.
- An explicit disabled row revokes entry.
- An explicit enabled row restores entry.
- Granting already-inherited access is an idempotent no-op; it does not create an unnecessary row or audit event.
- The management snapshot shows effective state for active workspace members.
- Writes use the existing central module-role advisory-lock key and an expected-`updated_at` compare-and-set check.
- Actual changes are recorded through the existing role change request and audit tables.

## Entry enforcement

The signed application-entry check is applied at the existing service boundaries:

- FM1 Ticketing: `private.fm1_assert_workspace`
- Chatroom: `private.chatroom_actor`
- WorkTracer Portal: `dda.signed_snapshot` and `dda.signed_submit`
- IntraCom Portal: `intracom.require_actor`
- WASS/PSTI Inventory: `inventory.require_workspace`
- Paseo de Lomboy: the signed CRM entry RPC `paseo_crm_entry_v1`

These checks apply to the canonical Work Management workspace. Existing behavior outside that workspace is preserved.

Paseo's public guest booking entry remains independent. Ordinary CRM entry returns the guest projection; the existing venue administrator membership remains necessary for the bounded management projection. Application access does not create or modify venue administrator membership.

## Acceptance coverage

The disposable PostgreSQL 17 workflow verifies:

- All six applications default to inherited access without creating rows.
- Individual revocation and regrant with authoritative readback.
- Idempotent writes and stale revision rejection.
- Signed-context map and revision synchronization.
- Access-only rows never appear as operational roles.
- The database rejects an operational role for a new application-entry-only module.
- All six service entry guards deny revoked access and preserve other applications.
- WorkTracer read and write paths are both gated.
- Paseo guest and administrator projections remain separate.
- Existing memberships, workspace membership, role snapshots, and public guest entry remain unchanged.
- Management RPC privileges and direct table-write boundaries remain intact.
- Frontend registry, batch, route, CAS, and Paseo signed-entry contracts pass Node tests.

No new permission table, domain role, approval workflow, application membership, or external dependency is introduced.
