# CP-FRT-ROLE-CONSOLIDATION-01A — Qualification and compatibility plan

Baseline inspected: main aa981b51b9be10253b25028593c792269aaac185, 2026-12-15.
This increment is read-only engineering qualification, not role activation.

## Approved target

| Legacy Fund Tracker role | Proposed application role |
| --- | --- |
| GENERAL_MANAGER | System Admin |
| FINANCE_MANAGER | Finance / Executive |
| FINANCE_APPROVER | Finance / Executive |
| REQUESTOR | Employee / Requestor |

Finance / Approver / GM is a workflow perspective, not another role. These labels apply only to fund-released-tracker; they do not grant global CRM System Admin or change other applications. Internal proposed codes in the inventory script are provisional until the deployed contracts are reconciled.

## Source findings

- frontend/user-role-management.js: four codes in MODULE_ROLE_OPTIONS, workspace snapshot validation and existing apsyntra_role_frt_workspace_set writer.
- supabase/migrations/20261118052000_cp_urm_scoped02a_frt_roles.sql: explicit frt_memberships takes precedence over legacy module_role_assignments; an explicitly disabled membership must not fall back to a legacy grant. Existing signed sessions, scope, audit, revision and protected-account behavior must remain.
- frontend/frt-finance-workflow.js: approve/reject/revoke and liquidation approval candidate sets include FINANCE_APPROVER and GENERAL_MANAGER, not FINANCE_MANAGER; closure includes both finance roles. GM verification and archive have their own role checks. These are informational projections; the deployed RPCs require independent parity verification.
- frontend/frt-finance-readonly.js and frontend/frt-bank-execution.js also consume the old vocabulary.
- PRs #1549 and #1551 are merged; preserve the existing liquidation contract and signed readback.

The approved consolidation cannot safely be performed as a string replacement. A single finance role implies a capability decision wherever old finance roles differ. Do not choose union or intersection implicitly. Use existing centralized capability configuration if available and adequate; otherwise the required finance approval semantics must be established explicitly before activation. No new permission restrictions, account directory, parallel role system or auth flow are part of this increment.

## Read-only inventory

Use the following separately in the authorized database; do not publish user IDs, names, account details or financial records. Global counts are not effective workspace grants.

```sql
SELECT role, (enabled IS TRUE AND status = 'active') AS enabled, count(*) AS count
FROM public.frt_memberships GROUP BY 1,2 ORDER BY 1,2;

SELECT role, (enabled IS TRUE) AS enabled, count(*) AS count
FROM public.module_role_assignments
WHERE module_id = 'fund-released-tracker'
GROUP BY 1,2 ORDER BY 1,2;
```

Pass each source's aggregate rows independently to summarizeFundTrackerRoleInventory (numeric counts must be safe integers). The helper preserves legacy and proposed counts, flags unknown values and enabled finance roles, and never approves activation. It does not infer a user's effective role or mutate data.

## Next required execution

1. Inventory live schema, role constraints, active and disabled membership counts, fallback precedence and effective signed-role projections. Reconcile all role consumers and finance capability differences.
2. Produce one compatible forward migration and coordinated central UI update. Use existing membership and role configuration. Preserve legacy contracts during deployment, historical audit values, and existing grants until equivalence is demonstrated.
3. Qualify on disposable PostgreSQL and frontend tests: four old codes map into exactly three new choices; unchanged enabled/disabled state and workspace; no unintended authority differences, no global admin grant, no duplicate identity; existing create, approval, bank execution, liquidation, archive, voucher, and signed readback workflows; rollback path.
4. Merge qualified related changes together to public main without local setup. Activate production only with the reviewed migration and exact release evidence, then verify signed role configuration, refresh and cross-workspace behavior.

No production role changes, migration, runtime imports, financial writes, dependencies or model training are introduced by this qualification increment.


## 2026-12-16 amendment — Finance-stage capability parity

The Finance Manager / Finance Approver capability difference identified in this planning document is resolved by CP-FRT-APPROVAL-WORKFLOW-01A.6. The existing `FINANCE_MANAGER` role now shares Finance approve, reject, Finance approval revocation, and submitted-liquidation approval with the legacy `FINANCE_APPROVER` role. Existing `GENERAL_MANAGER` Finance-stage compatibility is retained; GM verification and its revocation remain exclusive to `GENERAL_MANAGER`.

This amendment does not consolidate or rename stored roles, change assignments, or add grants, RLS policies, Storage policies, administrators, or application-wide privileges. Other role-consolidation questions remain governed by their separate acceptance criteria.


The earlier no-production-migration statement described the read-only role-consolidation planning increment. CP-FRT-APPROVAL-WORKFLOW-01A.6 is a separate forward-only migration that changes only the existing FRT approval RPC eligibility and its read-only workflow projection. It does not consolidate role values, alter memberships, or add grants or RLS policies.
