# CP-INTRACOM-07A.4 — HR Membership Reconciliation and Acceptance Evidence

**Scope:** production HR directory membership, Daily Toolbox audience separation, and final acceptance evidence.

## Production membership

The approved intended recipient set contains three existing HR accounts. Each grant must use the existing `intracom.department_grant` mechanism for the existing workspace and `department_id = 'HR'`, with:

- `can_post = false`
- `can_moderate = false`

The existing `intracom.can_read()` contract remains authoritative. The duplicate employee-role identity and all IT identities are excluded.

**Production provisioning is not yet verified.** A rollback-only preflight was used to test the original membership contract and did not persist changes. The last successful pre-write audit reported zero HR grant rows. A later production insert attempt and its readback were interrupted by database connection timeouts; no successful post-commit verification was returned. The final grant state must therefore be re-read before access is treated as provisioned. Do not assume that the intended recipients currently have HR access.

The Supabase project reported `ACTIVE_HEALTHY`, while its health diagnostics separately reported sustained Auth HTTP 5xx failures. Both the SQL connector and dashboard SQL editor experienced connection timeouts for table reads/writes. A simple dashboard `SELECT 1` succeeded, but the grant operation did not return a confirmed result. No additional write attempts should be made until the production query path is stable.

No change was made to `intracom.can_read()`, RLS policies, table privileges, role memberships, storage policies, or scheduler configuration.

## Identity reconciliation

The canonical Ma. Elizabeth HR identity is the existing HR-role account. The separate employee-role identity remains excluded from the intended HR recipient set.

The literal `.com.oh` domain supplied in the request did not match an existing account; the matching duplicate candidate uses the organization's `.com.ph` domain. No account was deleted, disabled, or transferred.

The dependency review identified one active workspace membership, one TimeTracker department mapping, one non-null TimeTracker department-audit record, and seven cross-application module-role assignments. The account has no recorded sign-in, active authentication session, refresh token, or owned Storage object. The historical audit record references the profile through a non-null `NO ACTION` foreign key, so hard deletion would violate audit integrity. The recommended disposition is controlled retirement that disables sign-in and application roles, deactivates the workspace membership, removes the duplicate active TimeTracker mapping, and preserves the audit record. This retirement remains pending confirmation of the exact account address and retirement scope.

No employee email addresses or authentication identifiers are stored in this public implementation document.

## Regression coverage

PR #1453 was merged into public `main` at `61f898b907f6c18f09e592d5c7dd645e38f960a9`.

The disposable PostgreSQL fixture `scripts/sql/intracom-toolbox-briefing-test.sql` verifies:

- Three selected HR recipients can read HR through the existing membership contract.
- All three selected grants remain read-only.
- A same-name duplicate HR directory identity without a grant cannot read HR.
- An unselected IT identity receives no HR grant and cannot read the HR snapshot.
- A selected HR recipient can read the separate HR briefing through the signed RPC.
- The fixture-only publisher used to create representative HR discussion data is separate from the three read-only recipients.

The existing fixture and browser suite cover Group/HR snapshot separation, counts, filters, navigation, snapshot persistence, scheduler retry, live-view fallback, duplicate-publication prevention, and two-session persistence.

**Verified CI evidence:**

- Workflow `48735262508`: PostgreSQL, Realtime/attachment, and GoTrue browser jobs passed.
- `INTRACOM_TOOLBOX_BRIEFING_FIXTURE_PASS`: passed.
- `INTRACOM_M8_TOOLBOX_BROWSER_PASS` and `INTRACOM_M8_REPORTS_BROWSER_PASS`: passed.
- `INTRACOM_M9_RELOAD_AND_TWO_SESSION_PERSISTENCE_PASS`: passed.
- `INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS`: four viewports, seven surfaces, two themes.

The live signed IT check displayed the Group snapshot and did not expose the HR scope. This is a negative-access check only; it is not a substitute for positive signed HR acceptance.

## Latest mainline production release

The latest public-main release was deployed and verified:

- Main revision: `61f898b907f6c18f09e592d5c7dd645e38f960a9`
- Workflow: [48736344509](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48736344509)
- Existing Cloudflare Worker: `apsyntracrm`
- Worker version: `bf26d546-352f-44a8-8fc5-a65b110aea53`
- Exact public asset fingerprints recorded: 1,040
- Hosted inventory parity: 19 assets
- Chatroom parity: 5 assets
- Fund Tracker parity: 7 assets
- Release intent: true
- Deployment: success
- Hosted verification: success
- Rollback: skipped

The hosted Worker browser acceptance reported React rendering and Lucide inline SVG icons across desktop (1440×900), tablet portrait (834×1112), tablet landscape (1024×768), and mobile (390×844), with zero horizontal overflow, page errors, console errors, or failed requests.

## Existing production architecture

- One existing workspace scheduler job remains responsible for Daily Toolbox snapshots.
- The configured timezone remains Asia/Manila.
- The scheduled briefing time remains 07:00 on configured workdays.
- Published snapshots remain immutable; live view remains the compatibility fallback.
- No new service, scheduler, database, or model-training mechanism is introduced.
- The inference-only architecture remains unchanged; no gradient descent, backpropagation, fine-tuning, training loop, or model-weight update mechanism is introduced.

## Acceptance status

| Gate | Evidence |
|---|---|
| Intended HR recipient set | Defined: three existing HR accounts; duplicate employee-role identity excluded |
| Permanent production HR grants | **Pending:** no confirmed post-commit readback; last successful pre-write audit found zero HR grant rows |
| Read-only grant flags | Required by the fixture and production insert; final production verification pending |
| Duplicate and IT exclusion | Disposable regression passed; live signed IT negative check passed before the timed-out production write; post-write verification pending |
| Existing membership function and RLS | Preserved; no policy or function changes |
| Disposable HR membership regression | PASS — workflow `48735262508` |
| Snapshot, count, filter, navigation, retry, persistence, and live fallback | PASS — disposable SQL and browser evidence in workflow `48735262508` |
| Responsive acceptance | PASS — four viewports, seven surfaces, two themes |
| Genuine signed HR browser acceptance | Pending a production session for an existing HR account |
| Duplicate account retirement | Pending exact account-address and scope confirmation; hard deletion is blocked by the non-null TimeTracker audit reference |
| Latest mainline Worker deployment | VERIFIED — workflow `48736344509`, Worker version `bf26d546-352f-44a8-8fc5-a65b110aea53` |
| Formal CP-INTRACOM-07A closure | **Not closed:** production grant readback, signed HR acceptance, and duplicate-account disposition remain outstanding |

The current signed browser sessions are IT accounts. They are not used as substitutes for signed HR acceptance.
