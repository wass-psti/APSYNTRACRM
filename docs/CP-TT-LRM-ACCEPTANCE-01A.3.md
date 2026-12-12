# CP-TT-LRM-ACCEPTANCE-01A.3 — Final HR/Employee Session Acceptance and Certification Closure

**Record status:** In progress — genuine HR and Employee account-holder acceptance remains outstanding.

**Scope:** Complete the final TimeTracker Leave Manager acceptance gates. Preserve the existing application, production data, roles, memberships, migrations, deployments, and signed-in sessions. This is an acceptance and verification workstream, not an application redesign.

## Preserved implementation and release baseline

- Repository: `wass-psti/APSYNTRACRM` — public repository; default branch remains `main`.
- Public `main` revision used as the implementation base for this checkpoint: `64e89848791e18992edf9e137a107b36cd57f82b`.
- Previously merged Leave Manager implementation PRs: #1475 and #1476. Related subsequent mainline integration/release history includes #1486, #1488 and #1489.
- Previously verified Leave Manager asset SHA-256: `ad5155de27edee0e12a3a4a511b80f2b0413d8e463631a021dce1b695dfd4c87`.
- Previously verified LRM production Worker reference: `0dfe129b-59c5-4dce-8606-eafd0c44c705`.
- Current platform release reference retained from the subsequent application-access release: `d0b8085d-2139-4712-8848-89616e7570a2`. This acceptance change does not request or perform another deployment.
- Production migration ledger contains the six Leave Manager versions below, each previously verified exactly once. No production migration is added by this checkpoint:
  - `20261201210000` — native Leave Manager foundation.
  - `20261201230000` — delegated filing foundation.
  - `20261211105626` — Bootstrap Administrator protection and HR Leave Manager control.
  - `20261211111644` — HR-only filing on behalf.
  - `20261211112609` — System Admin read visibility.
  - `20261211114230` — HR-only decision and balance RPCs.
- Existing TimeTracker regression workflow `48925663866` passed on `main`. Earlier signed application baseline workflow `48917999378` also passed.
- Previously verified responsive/runtime and hosted asset-parity evidence is retained; frontend tests do not replace genuine signed-user acceptance.

## Ten-milestone acceptance ledger

The retained history preserves milestone statuses but not the exact original labels. The following ten gates normalize the existing acceptance scope without reopening completed work.

| Milestone | Acceptance gate | Current evidence/status |
|---|---|---|
| M1 | Public repository, merged implementation and mainline continuity | **VERIFIED** — implementation PRs and subsequent mainline integration retained; repository remains public. |
| M2 | Automated frontend, integration and regression baseline | **VERIFIED** — GitHub Actions run `48933128268` passed; the LRM lifecycle fixture emitted `CP_TT_LRM_LIFECYCLE_PASS`, the M45 production schema fingerprint and object identities matched, and the retained artifact is `16599346468`. |
| M3 | Production Worker release and Leave Manager asset parity | **VERIFIED** — previously captured Worker and asset fingerprint evidence retained; no new deployment. |
| M4 | Production migration ledger and Leave Manager RPC contracts | **VERIFIED** — all six listed migrations are present exactly once in the production ledger; current production RPC definitions were inspected and match the HR-only filing, review/balance and System Admin read-visibility migrations. |
| M5 | Bootstrap Administrator and System Admin continuity | **VERIFIED** — previously confirmed Bootstrap Administrators and existing System Admin access retained; no role or membership changes. |
| M6 | Genuine HR session: filing on behalf, approval, rejection feedback, balance adjustment, history and notifications | **PENDING** — an actual HR account holder must authenticate and complete the workflow. Synthetic database coverage is supplemental only. |
| M7 | Genuine Employee session: self-filing, request status, balance, notifications, history and session persistence | **PENDING** — an actual Employee account holder must authenticate and complete the workflow. The earlier System Admin acceptance does not substitute for this gate. |
| M8 | Production attendance audit provenance and read-only Leave Manager reconciliation | **VERIFIED** — the December 12 attendance-admin event was attributed to the designated General Manager account through the audit ledger and before/after evidence. No genuine attendance record was changed or reversed. Detailed production row counts, actor/record identifiers and fingerprints remain in the private acceptance evidence, not in this public source record. |
| M9 | Desktop/tablet/mobile responsive behavior and signed-session continuity | **PARTIAL** — responsive acceptance passed previously; genuine HR/Employee reload and session-continuity evidence remains pending. |
| M10 | Independent evidence review, HR/Employee sign-off and final ten-gate certification | **PENDING** — no signature or completion status will be fabricated. |

## Disposable synthetic lifecycle coverage

The existing M45 replay captures a December 5 production schema baseline. Its historical LRM foundation migration predates the December 11 HR-only contract, so the test runner now applies a narrowly scoped LRM overlay **only after** the historical M45 production schema-parity comparison has passed.

The disposable overlay consists of:
- The LRM-specific helper, trigger, reviewer-notification and initial snapshot definitions extracted from migration `20261211105626`. Unrelated Bootstrap Administrator and Project Leads changes, including production-identity assertions, are deliberately excluded.
- The exact complete production migrations `20261211111644`, `20261211112609` and `20261211114230`.

The overlay and fixture execute only inside the GitHub-hosted disposable PostgreSQL 17 M45 replay database. No production database connection, production account, credential, token or production row is used. No production migration, role change, membership change, production write or Cloudflare deployment is included.

The synthetic fixture creates two non-login identities and exercises the current Leave Manager contracts:

1. Employee self-filing and retry idempotency.
2. HR delegated filing and retry idempotency.
3. HR credit allocation and balance-adjustment idempotency.
4. HR paid approval and exactly one credit deduction.
5. HR rejection with required feedback and no additional deduction.
6. Decision idempotency, immutable history/ledger counts and employee notifications.
7. Employee and HR Leave Manager snapshot contracts.
8. Transaction rollback and post-rollback fixture-residue checks.

The fixture's database mutations are rolled back. The existing inference-only architecture remains unchanged; no training, fine-tuning, gradient descent or model-parameter update path is introduced.

## Genuine account-holder completion still required

- An actual HR account holder must sign in using their own account and complete the HR workflow in the deployed application.
- An actual Employee account holder must sign in using their own account and complete the employee workflow in the deployed application.
- Each holder must personally authenticate. Passwords, recovery codes, session tokens and credentials must not be requested, copied or shared.
- Verify session continuity after refresh/reopen and responsive behavior on desktop, tablet and mobile. Capture the authenticated role, workflow result, timestamp and non-sensitive evidence reference.
- Do not use the General Manager or System Admin session as a substitute for either signatory.

**Closure rule:** M6, M7, M9 and M10 remain open until genuine HR and Employee session evidence is recorded and all ten gates have independently verifiable evidence. Synthetic CI success alone cannot close either human sign-off milestone.
