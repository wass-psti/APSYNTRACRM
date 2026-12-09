# CP-INTRACOM-UI-05A — Operational Handover

**Disposition:** Technical handover complete for the CP-INTRACOM-UI-05A React-native repository integration scope (M1–M12).
**Repository:** [wass-psti/APSYNTRACRM](https://github.com/wass-psti/APSYNTRACRM) — PUBLIC.
**Production portal:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/
**Supabase project:** APSYNTRACRM — `jtlusodorfnyzgyuewkz`, PostgreSQL 17.6.1, `ap-southeast-2`.
**Application/migration baseline after CP-INTRACOM-NATIVE-01B.4 R1:** `21355cdc65c719da860a8e4178129a1e8ec9cedd`.
**Production Worker delivery:** [workflow 48244317712](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317712) — successful, 8/8 jobs, 5,034 frontend tests with 0 failures, 971 public asset fingerprints, 19/19 hosted assets matched; Worker version `5c268b4b-2be4-4d62-a40c-511be729c2dd`. **Post-R1 migration replay:** [workflow 48244317686](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317686) passed. **Native repository acceptance:** [workflow 48244317918](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317918) passed 2/2 jobs.

## 1. What is handed over

The React-native INTRACOM portal is integrated into the existing APSYNTRA CRM host and uses the existing signed Supabase repository contract. The handover includes:

- Shared React host and native portal lifecycle.
- TimeTracker-first directory projection and department navigation.
- Native Discussion Feed, search, filters, status views and cursor pagination.
- Thread detail, replies, activity and resolution history.
- Supported lifecycle commands and durable command receipt recovery.
- Department Workspaces.
- Live Daily Toolbox counts and drill-down queues.
- Management Reports when the signed directory response includes the corresponding reporting capability.
- Desktop, tablet portrait, tablet landscape and mobile acceptance.
- Existing deployment, hosted asset verification and rollback workflow.
- Production migration inventory, ordinary posting roster evidence and recovery acceptance references.

## 2. Runtime architecture

The runtime path is:

1. The existing APSYNTRA CRM application host and signed Work Management session.
2. `frontend/intracom-host.js` — native React mode is enabled with `INTRACOM_NATIVE_ENABLED=true`.
3. `frontend/apps/Intracom/ui/NativePortal.js` — React-native presentation and component lifecycle.
4. `frontend/apps/Intracom/native-repository.js` — adapter for the existing signed CRM RPC client.
5. The seven installed public RPC endpoints and the `intracom` PostgreSQL schema.

The synthetic `DemoPortal` remains an isolated demonstration mode. Native mode does not read demo storage, fall back to synthetic records or present disposable fixture content as production persistence. The production browser session was observed displaying `Native CRM data`, `Connected to native CRM data` and `Live synced`.

## 3. Installed repository contract

The seven production public RPCs are:

| RPC                         | Purpose                                                |
| --------------------------- | ------------------------------------------------------ |
| `intracom_directory_v1`     | Signed directory, department and capability projection |
| `intracom_list_v1`          | Filtered, cursor-paginated discussion feed             |
| `intracom_detail_v1`        | Thread, replies, events and resolution detail          |
| `intracom_submit_v1`        | Idempotent, versioned lifecycle commands               |
| `intracom_toolbox_v1`       | Live status/owner counts and queues                    |
| `intracom_participation_v1` | Participation and department reporting                 |
| `intracom_receipt_v1`       | Durable lookup of committed command acknowledgements   |

The six original signed RPC definitions and their contracts are preserved. The receipt endpoint is additive. Production catalog inspection confirmed all seven are executable by `authenticated`; anonymous execution is not granted.

## 4. Production database state

The following is a read-only production snapshot taken on 2026-12-09 after the first live native discussion was created. No production fixture records were inserted.

| Object                             | Production rows |
| ---------------------------------- | --------------: |
| Ordinary department posting grants |              35 |
| Moderation grants                  |               0 |
| Group grants                       |               0 |
| Threads                            |               1 |
| Replies                            |               0 |
| Thread events                      |               1 |
| Resolutions                        |               0 |
| Thread revisions                   |               0 |
| Command receipts                   |               1 |

The 35 ordinary posting grants remain distributed as follows:

| Department                   | Ordinary posting grants |
| ---------------------------- | ----------------------: |
| Engineering (ENG)            |                      21 |
| Finance (FIN)                |                       3 |
| General Administration (GA)  |                       1 |
| Information Technology (IT)  |                       3 |
| Materials and Logistics (ML) |                       5 |
| Sales and Marketing (SALES)  |                       2 |
| **Total**                    |                  **35** |

This is an integrated production portal with one genuine live discussion. The persisted record is `IC-0001` (General Administration, Issue, Open, High), with zero replies, one create event and one durable command receipt. Read-only provenance checks confirmed the creator has an active profile, active Work Management membership and an INTRACOM directory entry; the thread author, create-event actor and receipt actor match, and the receipt response references the same thread. The refreshed signed-in production browser rendered `IC-0001` and an Open count of 1. Disposable records used for persistence, concurrency, lifecycle and responsive acceptance remained in isolated PostgreSQL/GoTrue test environments. One live record demonstrates initial operational use, not broad employee adoption.

## 5. Migration inventory

The production INTRACOM migration history includes:

| Version          | Migration                                                  |
| ---------------- | ---------------------------------------------------------- |
| `20261208021027` | `intracom_core_persistence_cp_intracom_native_01a`         |
| `20261208021107` | `intracom_core_read_cp_intracom_native_01a`                |
| `20261208024009` | `intracom_signed_rpc_cp_intracom_native_01a`               |
| `20261208024123` | `intracom_directory_reconciliation_cp_intracom_native_01a` |
| `20261208024930` | `intracom_ga_canonical_identity_cp_intracom_native_01a`    |
| `20261208135043` | `cp_intracom_native_01a1_ordinary_posting_roster`          |
| `20261209000000` | `intracom_command_receipt_recovery_cp_intracom_native_01b` |

The 01A.1 roster migration is a production-specific applied-only migration. The 01B receipt-recovery migration is registered exactly once. Do not reapply either migration as part of UI-05A maintenance.

## 6. Operational verification

For routine verification, use the existing mainline workflow rather than a local deployment:

1. Confirm the repository remains public and the intended revision is on `main`.
2. Run or inspect [APSYNTRA CRM Frontend Validation](https://github.com/wass-psti/APSYNTRACRM/actions/workflows/apsyntra-frontend.yml).
3. Require all PostgreSQL and frontend jobs to pass.
4. Require the release-intent check to pass before deployment.
5. Require the hosted inventory to match the exact main commit.
6. Require the hosted browser acceptance to complete before declaring delivery successful.
7. Use the existing workflow rollback path if post-deployment acceptance fails.

The latest verified production Worker delivery is [48244317712](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317712) on main revision `21355cdc65c719da860a8e4178129a1e8ec9cedd`. It passed all eight jobs and 5,034 frontend regression tests with zero failures, recorded 971 exact public asset fingerprints, deployed Worker version `5c268b4b-2be4-4d62-a40c-511be729c2dd`, and verified 19/19 hosted assets against the exact main commit. Hosted responsive acceptance covered desktop, tablet portrait, tablet landscape and mobile. The PostgreSQL 17 M45 replay passed in [48244317686](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317686), and the native repository contract passed in [48244317918](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317918).

## 7. Acceptance evidence

| Scope                                         | Evidence                                                                                                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1–M5 shared host, directory, feed and detail | [PR #1192](https://github.com/wass-psti/APSYNTRACRM/pull/1192); native browser acceptance marker in workflow 47995000382                                                                      |
| M6 lifecycle operations                       | [PR #1215](https://github.com/wass-psti/APSYNTRACRM/pull/1215); 11 lifecycle actions passed                                                                                                   |
| M7 Department Workspaces                      | [PR #1219](https://github.com/wass-psti/APSYNTRACRM/pull/1219); seven department projections and 43 directory identities observed in the signed production session                            |
| M8 Daily Toolbox and Management Reports       | [PR #1220](https://github.com/wass-psti/APSYNTRACRM/pull/1220); live count/filter/report acceptance                                                                                           |
| M9 persistence and synchronization            | [PR #1225](https://github.com/wass-psti/APSYNTRACRM/pull/1225); two-session read/reload parity                                                                                                |
| M10 concurrency and recovery                  | [PR #1225](https://github.com/wass-psti/APSYNTRACRM/pull/1225); idempotency, stale-write and concurrent-session acceptance                                                                    |
| M11 responsive acceptance                     | [workflow 48008290886](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48008290886); four viewports, six surfaces, two themes                                                           |
| M12 release certification                     | [PR #1227](https://github.com/wass-psti/APSYNTRACRM/pull/1227); candidate, post-merge and mainline release checks                                                                             |
| Native production activation                  | [CP-INTRACOM-NATIVE-01A.1](CP-INTRACOM-NATIVE-01A.1.md); production deployment workflow 48091228640 and signed acceptance workflow 48091229639                                                |
| Durable receipt recovery                      | [CP-INTRACOM-NATIVE-01B](CP-INTRACOM-NATIVE-01B.md); R1–R10 closed, production migration and signed receipt lookup verified                                                                   |
| Live production discussion                    | Read-only record/event/receipt reconciliation plus refreshed signed hosted feed; `IC-0001` visible and Open count 1                                                                           |
| Post-R1 native repository acceptance          | [workflow 48244317918](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317918); 2/2 jobs passed, including PostgreSQL persistence/concurrency and two-session GoTrue/Chromium      |
| Current-main deployment                       | [workflow 48244317712](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48244317712); 8/8 jobs, 5,034 frontend tests, Worker `5c268b4b-2be4-4d62-a40c-511be729c2dd`, 19/19 hosted assets |

## 8. Scope boundaries and deferred capabilities

The CP-INTRACOM-UI-05A milestone scope is complete. It is not equivalent to completion of every feature in the broader INTRACOM Portal Implementation Guide.

The current native backend contract explicitly defers:

- Notifications and delivery preferences.
- Read/follow/mute state.
- Administrative membership editing.
- Scheduled start-of-day toolbox snapshots. The current toolbox is a live count, not a scheduled snapshot.
- Monthly Top 3 recognition.
- Office attribution.
- Attachment and file storage.

Management Reports are shown only when the signed directory response includes reporting capability. The current signed-in production session did not expose Management Reports; no moderator grants are present in the ordinary posting roster. The disposable tests verify those role-specific workflows using isolated test identities; they do not create production moderator assignments.

Company Announcements and guided onboarding are not M9/M10 deliverables in the approved UI-05A milestone plan and are not certified by this handover.

## 9. Handover limits

- Technical documentation, architecture, migrations, deployment evidence and recovery evidence are handed over by this record.
- One genuine production discussion is present and visible in the refreshed hosted feed; broader employee adoption and sustained operational usage remain unproven.
- No department moderators, backups or group moderators were added. Existing production assignments are preserved.
- Formal IT and participating department-lead sign-off, and a named operational support owner, are not evidenced by the technical acceptance records. They must not be represented as signed off by this document.
- The broader initial-release capabilities listed above require their own scoped implementation and acceptance.

## 10. Engineering constraints

This workstream adds no gradient descent, backpropagation, training, retraining, fine-tuning, iterative model-parameter updates or model-training dependencies. The existing inference-only architecture is unchanged.
