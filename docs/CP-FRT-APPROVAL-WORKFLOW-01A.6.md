# CP-FRT-APPROVAL-WORKFLOW-01A.6 — Finance Manager role parity

## Objective

Align the existing `FINANCE_MANAGER` role with the existing legacy `FINANCE_APPROVER` role for Finance-stage actions. Preserve all role values, existing GM behavior, request lifecycle, audit records, liquidation history and bank-execution rules.

## Role capability contract

| Existing role | Finance approve/reject/revoke | Submitted liquidation approval | GM verify/revoke | Close |
|---|---:|---:|---:|---:|
| `FINANCE_MANAGER` | Yes | Yes | No | Yes |
| `FINANCE_APPROVER` | Yes | Yes | No | Yes |
| `GENERAL_MANAGER` | Existing compatibility retained | Existing compatibility retained | Yes | Yes |

The GM-only verification boundary is unchanged. Existing bank execution remains available to the same existing Finance/GM roles.

## Implementation

- Forward migration `20261216180001_cp_frt_approval_workflow_01a6_finance_manager_parity.sql` replaces only `frt_request_action` and `frt_restricted_request_detail`.
- Existing `FINANCE_MANAGER`, `FINANCE_APPROVER`, and `GENERAL_MANAGER` values remain intact.
- The migration adds no table DDL, financial DML, role assignments, GRANT/REVOKE statements, RLS changes, Storage changes, or new RPCs.
- Frontend workflow projection and approval notification eligibility include `FINANCE_MANAGER`; GM verification remains exclusive to `GENERAL_MANAGER`.
- The migration version follows the current mainline TimeTracker migration `20261216180000`; the disposable PostgreSQL runner applies the existing approval migration first, then this forward migration, before role/lifecycle and concurrency acceptance.

## Acceptance criteria

1. Finance Manager can approve, reject and revoke Finance approval.
2. Finance Manager can approve a submitted partial liquidation using the existing cumulative submission workflow.
3. Finance Approver compatibility remains functional.
4. General Manager retains existing Finance-stage compatibility and can verify requests.
5. Finance Manager cannot perform GM verification or revoke GM verification.
6. Frontend candidate projection and approval notifications match the backend contract.
7. Concurrent Finance approvals retain the existing row-lock and single-audit-event behavior.
8. WAO, WASS and PSTI disposable workflows pass; production financial records are not used for test writes.
9. Migration is forward-only, registered once, and preserves existing function grants and ownership.
10. No model training, gradient descent, backpropagation, or training-related dependencies or execution paths are introduced.
11. Chromium acceptance covers all nine WAO/WASS/PSTI × desktop/tablet/mobile combinations using disposable browser fixtures.

## Verification boundaries

Production migration application, Cloudflare deployment, authenticated Finance/GM browser acceptance, and live asset verification are separate from disposable CI results. Production acceptance must use existing authorized Finance Manager and General Manager sessions, remain read-only, and avoid synthetic production transactions or changes to existing business requests. No credentials are extracted and no role or permission assignments are changed.
