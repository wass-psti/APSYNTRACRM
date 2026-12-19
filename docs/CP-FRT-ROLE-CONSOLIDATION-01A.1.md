# CP-FRT-ROLE-CONSOLIDATION-01A.1

## Operational role choices

The existing signed Fund Tracker role assignment service remains authoritative. The user-facing role editor exposes exactly three choices:

| Role choice | Signed backend value |
| --- | --- |
| System Admin | GENERAL_MANAGER |
| Finance / Executive | FINANCE_MANAGER |
| Employee / Requestor | REQUESTOR |

Existing FINANCE_APPROVER assignments display Finance / Executive. Selecting the same role for such an assignment retains its exact stored value, including re-enabling a disabled assignment through the existing access workflow. New Finance / Executive selections use FINANCE_MANAGER. A deliberate change to another role changes the stored role as before. No new finance approver capability is granted; current GM approval and historical finance approver behavior remain intact. The legacy backend code is retained for compatibility, not exposed as a fourth selectable role.

The centralized permission matrix was inspected and is proposal-only; it cannot serve as an effective granular finance capability configuration without separate activation. Do not use it to infer or grant finance approval. System Admin here means Fund Tracker only, not CRM-wide administrator.

## Scope

- Shared role choices and display labels, native application editor, central individual and batch editor, role labels in signed Fund Tracker fallback and React presentations.
- Existing access-only flows, workspace scoping, revisions, disabled assignments, backend role vocabulary, audits and liquidation workflows remain unchanged.
- No schema migration, production role update, new permissions, new dependencies or model training.
- No new parallel directory or role writer. New canonical database codes are intentionally not activated; a future physical code migration would require independent authorization and demonstrated parity. This change does not implement bank-level fund-source CRUD or the outstanding liquidation batch-settlement workflow.

## Qualification

Candidate includes the earlier inventory helper and tests from PR #1553. Run focused new role-choice and previous inventory tests, complete frontend regression, relevant database and release qualification, then merge the cumulative candidate to public main without redundant independent merges. Exact hosted assets and signed desktop/tablet/mobile role editor and readback remain separate acceptance gates. The production inventory from the preceding checkpoint identified two enabled GENERAL_MANAGER, three FINANCE_MANAGER, four REQUESTOR workspace rows and no FINANCE_APPROVER workspace rows; legacy global rows were 35 enabled and one disabled REQUESTOR. These are aggregate stored counts, not effective user grants.


## 2026-12-16 amendment — CP-FRT-APPROVAL-WORKFLOW-01A.6

The earlier statement that no Finance Manager approval capability was granted describes the prior role-consolidation scope and is superseded for Finance-stage actions by CP-FRT-APPROVAL-WORKFLOW-01A.6.

The existing `FINANCE_MANAGER` and legacy `FINANCE_APPROVER` role values now share Finance approval, Finance approval revocation, request rejection, and submitted-liquidation approval. `GENERAL_MANAGER` retains its existing Finance-stage compatibility. GM verification and its revocation remain exclusive to `GENERAL_MANAGER`.

No role values, role assignments, central module-role assignments, grants, RLS policies, workspace membership rules, bootstrap identities, or administrator privileges are added or changed. Existing closure and bank-execution behavior remains unchanged.


The earlier statement that this increment introduced no new permissions applied to the role-label consolidation scope and is superseded only by the bounded CP-FRT-APPROVAL-WORKFLOW-01A.6 action-eligibility correction. Existing `FINANCE_MANAGER` members now receive the same Finance-stage approve, reject, revoke and submitted-liquidation approval capabilities as `FINANCE_APPROVER`. This is implemented in the existing FRT RPC contract; it does not add a stored role, membership, GRANT, RLS policy, global privilege or GM verification capability.
