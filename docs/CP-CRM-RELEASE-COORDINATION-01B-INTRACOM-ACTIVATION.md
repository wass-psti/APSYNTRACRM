# CP-CRM-RELEASE-COORDINATION-01B — INTRACOM native activation readiness

Status: NO-GO for production SQL, roster and operational enablement pending exact approval.
Latest public main baseline before CP-INTRACOM-UI-05A: `84f90a999ab372dce514f26b73a5d9d120285eec`.
Original INTRACOM foundation was integrated via PR #1069; the directory reconciliation candidate was added through the subsequent 03B work.
The four existing SQL candidates are intentionally outside the production migration directory. They are proposed ordered activation sources, not applied migrations.

| Order | Existing source under supabase/migration-candidates | Bytes | SHA-256                                                          |
| ----- | --------------------------------------------------- | ----: | ---------------------------------------------------------------- |
| 1     | intracom-core-persistence.sql                       | 19685 | 2b612356376d39643c49c5e3db6924195f829d70a929ad74a9137a9a1bd6a9b9 |
| 2     | intracom-core-read.sql                              | 14229 | 783cb6f0e042c17827caadc93b368978d226e2d7e6d0971953e3d429ab786688 |
| 3     | intracom-signed-rpc.sql                             | 14707 | f819269bbc690387ea149a392710b5b025b5869734d65496a74f5151628d8bfe |
| 4     | intracom-directory-reconciliation.sql               |  6163 | 5eb16470b1ccaacb1c70f7e676e4b12ee5a903ff4865d4d37b6e0fff024a3bae |

Disposable evidence: workflow 47030202376 passed both PostgreSQL and GoTrue/Chromium jobs on candidate 76a442376a0ca377f7668fbe57aa5b92523e2876. Its tree exactly matched merge 5dd7f848a8fc77534d9d0438c9eef95801c96399. This is not production acceptance.

## Read-only production reconciliation, 2026-12-03

Production catalog reports PostgreSQL 17; public.profiles.id uuid and display_name text, public.workspace_members.workspace_id/user_id uuid and active boolean, dda.person.id/workspace_id uuid, department_id text, name/company/position/employee_id text, and dda.department.id text and workspace_id uuid exist. Required helpers auth.uid() returns uuid, private.wm_board_config_session_active() returns boolean, public.current_workspace_id(uuid) returns uuid. Recheck immediately before any production apply; catalog presence alone does not establish behavior or compatibility of every SQL statement.

Historical 2026-12-03 aggregate: 44 active members, 43 DDA records, 39 matching, five active accounts unmatched. This snapshot is superseded for identity projection by CP-IC-CRM-03B, whose later read-only UUID reconciliation verified 43/43 active Work Management identities. The fourth candidate uses the existing TimeTracker-first UUID projection and canonical INTRACOM-only General Administration department ID `GA`; it does not modify TimeTracker or DDA source rows. Department IDs ENG, FIN, HR, IT, ML, SALES and OJT_PENDING; no Management ID. No active matched DDA department heads found by is_head. Company values in the observed DDA rows are blank. No office column. Do not derive grants from DDA membership/head indicators or fabricate company/office values.

The implementation guide v1.4 dated 2 December 2026 is proposed for implementation. It requires explicit posting membership, moderator/backups, restricted HR/IT membership and HR-approved IT posting, separate group moderation and reporting grants. No approved named roster or exact production activation approval was recovered. No account IDs, names, email addresses or seed data are recorded here.

## Ordered activation procedure — approval required

1. Pin current main revision and SHA-256 of all four candidates. Confirm exact catalog preconditions, no conflicting intracom schema/RPCs, latest migration ledger and production fingerprint. Confirm the Work Management roster and intended department mapping. Verify updated exact-candidate disposable persistence, signed RPC, concurrent transaction and GoTrue browser workflows, including rejection controls. Do not execute production SQL until the exact migration and roster are approved.
2. Through the existing migration generation and deployment process, register the four ordered source files as forward migrations with unique production versions. Preserve statement contents and checksums; preserve existing applied-only and compatibility metadata. Verify the generated migration manifest and full replay source. Before approval, present generated versions, SQL diff and rollback/recovery evidence. Do not substitute ad hoc SQL or invent production versions.
3. Apply core persistence, core reads, signed RPC boundary, then directory reconciliation using the approved production migration mechanism. Respect each source transaction boundary. On failure stop, record the applied prefix/ledger and repair through approved migration recovery; never automatically drop persisted discussion data. Confirm eight expected private tables (six core, two grants), two reconciled directory views, six public RPC signatures, intended grants and session/workspace behavior. Refresh schema fingerprint/ledger and verify replay parity.
4. Activate only the exact approved roster. Keep the application flag disabled until endpoint readback and signed acceptance prerequisites are satisfied. Do not seed moderator or HR grants from inferred identities.
5. Release the flag change through the existing exact-SHA coordinator. Verify actual approved test accounts and lifecycle (read, create, reply, assign, close, reopen, stale/duplicate command, reload persistence), desktop/mobile, light/dark, existing shared application regression, and hosted fingerprints. Use controlled non-sensitive test content. Keep HR records out of testing unless specifically approved. On frontend activation failure, revert the flag through the existing coordinated release; preserve committed data and investigate without destructive rollback.

Still deferred by the native backend contract: notifications, read/follow state, membership management UI, scheduled toolbox snapshot, recognition and file storage. Native runtime certification must be explicitly scoped to implemented behavior, not full guide launch certification.

## 01B.3 replay readiness

Before native activation, the three M45 inventory queries must include the INTRACOM schema when present. The existing historical catalog fixtures remain pinned after the 20261203100000 production anchor; newly registered migrations replay after them. Source manifests, the production ledger, and the production fingerprint/object identity snapshots still require exact reconciliation after authorized SQL application. Do not refresh those snapshots from disposable fixtures or treat a preflight delta as production parity.

## CP-INTRACOM-UI-05A — React/native integration boundary

The React native portal and shared host integration are a frontend-only candidate. They retain the existing native repository adapter, six signed RPC contracts and four ordered SQL candidate fingerprints above. No candidate is copied into `supabase/migrations`, registered or applied by CP-INTRACOM-UI-05A.

The production flag remains `INTRACOM_NATIVE_ENABLED=false`. The UI work does not authorize a roster change, a grant change, a new role, or activation of HR data. The 43/43 UUID directory projection from CP-IC-CRM-03B remains the source of truth for any later controlled activation.

The current mainline disposable baseline workflow 47874176713 passed its PostgreSQL and GoTrue/Chromium jobs before this React migration. CP-INTRACOM-UI-05A must rerun the same disposable acceptance with the React native component before merge.
