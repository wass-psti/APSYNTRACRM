# CP-MS-CRM-11A.1 — Role-Aware Material Sourcing Feature Reconciliation

## Objective

Reconcile Material Sourcing's existing MRH role capabilities with the board permissions and frontend presentation state so the ordinary-entry route no longer hides every useful navigation action.

## Verified source contracts retained

- `material_request_hub_bootstrap(workspace_id)` supplies the authoritative workspace-scoped MRH role and its existing capability list.
- `mrh_native_ordinary_page` supplies the effective module-entry role and independent board VIEW state; the platform role ceiling can make this differ from the domain role.
- `work_board_access(board_id, 'edit')` remains authoritative for board editing.
- `mrh_create_material_atomic` continues to require the existing MRH ADMIN role and board EDIT access.
- Commercial item reads and procurement reads continue to use their existing signed board VIEW checks.
- Archive/restore continues to use the existing board EDIT lifecycle contract.

No database migration, role assignment, board membership, RLS policy, RPC, commercial record, pricing version, FX snapshot or procurement record is changed by this checkpoint.

## Role capability projection

| MRH role | Existing MRH capabilities |
|---|---|
| ADMIN | view, create, edit, approve, reject, release, comment, attach, admin |
| REQUESTOR | view, create, edit, comment, attach |
| APPROVER | view, approve, reject, comment, attach |
| WAREHOUSE | view, release, comment, attach |
| VIEWER | view |

The `create` capability above concerns Material Request Hub request records. It is not interpreted as permission to create a material-register row. The existing material creation contract remains ADMIN plus board EDIT.

## Frontend feature behavior

- All five defined MRH role types with `view` can discover the Add Material view when assigned.
- If the existing creation contract is not satisfied, Add Material opens the existing explanatory read-only state rather than an editable form or a misleading hidden action.
- Bulk Import and Batch Operations remain available only when the existing ADMIN plus board EDIT requirements are satisfied.
- Archive/Restore follows existing board EDIT eligibility and does not acquire an unnecessary MRH ADMIN requirement.
- Commercial cost reads, RFQ/procurement row actions, and Supplier/PO reference controls use their separate projected capabilities, each tied to the existing board VIEW contract. The RFQ/procurement row action remains visible in the automatic full-board renderer.
- Search, public-field filters, public CSV export, sorting, refresh and read-only material details remain available on the ordinary-entry route.
- The role and capability projection is refreshed from the signed bootstrap on each native-entry load; no local role cache is introduced.

## Production inventory baseline

Read-only production inspection before implementation returned 40 active, enabled MRH memberships: 2 ADMIN and 38 REQUESTOR. APPROVER, WAREHOUSE and VIEWER had no active assignments. Session inspection found active sessions for the two assigned roles. Signed-session function probes confirmed the selected ADMIN account's existing board VIEW/EDIT and ADMIN MRH capabilities, while the selected REQUESTOR account's ordinary entry has no board VIEW/EDIT. This checkpoint does not create assignments or promote users.

## Acceptance tests

1. Exercise ADMIN, REQUESTOR, APPROVER, WAREHOUSE and VIEWER capability projections using disposable signed-entry fixtures, including the ordinary route.
2. Verify ordinary-entry Add Material discoverability without rendering a submit form or exposing board-edit actions.
3. Verify full-board ADMIN plus EDIT retains Add Material, import, batch, archive/restore and procurement presentation.
4. Verify non-ADMIN board editors do not receive material creation, import or batch controls merely because their MRH role has a request-level `create` capability.
5. Verify board VIEW remains required for commercial and procurement read UI.
6. Verify the bootstrap domain role and capabilities remain authoritative and separate from the effective module-entry role, including the platform-admin role-ceiling case.
7. Verify session/workspace changes still invalidate the native entry.
8. Run focused Material Sourcing tests and production frontend build.
9. Merge the verified change to `main`, allow the existing main-branch production workflow to run, and compare hosted primary asset fingerprints to the merged revision.
10. Confirm no training, fine-tuning, gradient-descent or backpropagation execution path or dependency is introduced.

## Scope exclusions

No new role system, permission framework, role assignment, security expansion, backend authorization change, pricing engine, procurement workflow, or schema migration is introduced.
