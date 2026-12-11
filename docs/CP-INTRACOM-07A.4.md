# CP-INTRACOM-07A.4 — HR Membership Reconciliation and Acceptance Evidence

**Scope:** production HR directory membership, Daily Toolbox audience separation, and final acceptance evidence.

## Production membership

The approved production recipient set contains three existing HR identities. Each has one row in `intracom.department_grant` for the existing workspace and `department_id = 'HR'`, with:

- `can_post = false`
- `can_moderate = false`

The grants use the existing `intracom.can_read()` contract. The duplicate HR directory identity and all IT directory identities remain unselected.

Provisioning was performed as a data-only change. It did not alter `intracom.can_read()`, RLS policies, table privileges, role memberships, storage policies, or the existing scheduler.

## Identity reconciliation

The canonical Ma. Elizabeth HR identity is the existing HR-role account. The separate employee-role identity remains excluded from HR membership.

The requested duplicate-account cleanup is a separate identity lifecycle operation. The literal `.com.oh` domain supplied in the request did not match an existing account; the matching duplicate candidate uses the organization's `.com.ph` domain. No account was deleted, disabled, or transferred during HR grant provisioning.

The dependency review identified one active workspace membership, one TimeTracker department mapping, one non-null TimeTracker department-audit record, and seven cross-application module-role assignments. The account has no recorded sign-in, active authentication session, refresh token, or owned Storage object. The historical audit record references the profile through a non-null `NO ACTION` foreign key, so hard deletion would violate audit integrity. The recommended disposition is a controlled retirement that disables sign-in and application roles, deactivates the workspace membership, removes the duplicate active TimeTracker mapping, and preserves the audit record. This retirement remains pending confirmation of the exact account address.

No employee email addresses or authentication identifiers are stored in this public implementation document.

## Regression coverage

The disposable PostgreSQL fixture `scripts/sql/intracom-toolbox-briefing-test.sql` now verifies:

- Three selected HR recipients can read HR through the existing membership contract.
- All three selected grants remain read-only.
- A same-name duplicate HR directory identity without a grant cannot read HR.
- An unselected IT identity receives no HR grant and cannot read the HR snapshot.
- A selected HR recipient can read the separate HR briefing through the signed RPC.
- The fixture-only publisher used to create representative HR discussion data is separate from the three read-only recipients.

The existing fixture continues to cover group/HR snapshot separation, counts, filters, navigation, snapshot persistence, scheduler retry, late fallback, and duplicate-publication prevention.

## Existing production architecture

- One existing workspace scheduler job remains responsible for the Daily Toolbox snapshots.
- The configured timezone remains Asia/Manila.
- The scheduled briefing time remains 07:00 on the configured workdays.
- Published snapshots remain immutable; live view remains the compatibility fallback.
- No new service, scheduler, database, or model-training mechanism is introduced.

## Acceptance status

| Gate | Evidence |
|---|---|
| Production read-only HR grants | Verified: 3 selected recipients; zero posting or moderation grants |
| Unselected duplicate and IT membership | Verified: no HR read grant |
| Existing membership function and RLS | Preserved |
| Disposable HR membership regression | PASS — PostgreSQL job in workflow `48734574348` |
| Existing snapshot, retry, and live fallback regressions | PASS — same PostgreSQL fixture completed successfully in workflow `48734574348` |
| Signed IT negative-access check | Verified: Group snapshot displayed; HR scope and HR snapshot unavailable to the unselected IT account |
| Genuine signed HR browser acceptance | Pending an authenticated session for an existing HR account |
| Responsive HR browser acceptance | Pending genuine signed HR session; existing shared-component responsive suite remains in place |
| Duplicate account retirement | Pending exact account-address confirmation; hard deletion is blocked by the non-null TimeTracker audit reference |
| Latest mainline Worker release | Recheck after the consolidated merge |

The live signed IT check is a negative-access acceptance only. The current browser session is not an HR account and is not used as a substitute for signed HR acceptance.
