# CP-CRM-RELEASE-COORDINATION-01B — INTRACOM native activation readiness

Status: M1–M5 production backend migrations applied on 2026-12-08. Native frontend activation remains disabled pending exact ordinary posting, department moderator/backup, group moderation, restricted HR/IT and reporting roster decisions.
Source-alignment branch base: `6ea618b90627371ed755d73473646c806c355de8`; the repository remains public and preserves the intervening Project Leads and responsive top-bar merges.
The original INTRACOM foundation was integrated via PR #1069 and the React/native UI through CP-INTRACOM-UI-05A. The four ordered backend candidates and the fifth General Administration correction are now recorded in `supabase/migrations` and the production ledger.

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

The implementation guide v1.4 dated 2 December 2026 remains the operational baseline. The user approved full organizational rollout and the TimeTracker Employees directory as the authoritative identity/department source. That approval does not supply named moderator/backup assignments, an HR-approved HR/IT access roster, group moderator assignments or reporting permission. No grant rows are seeded. Do not infer elevated assignments from DDA supervisor indicators, CRM administrator status, Employee Evaluation supervisors or TimeTracker HR log visibility. No account IDs, names, email addresses or seed data are recorded here.

## Ordered activation procedure (original release sequence)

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

## Production application record — 2026-12-08

### Applied migrations

| Order | Production version | Migration                                                  | Result  |
| ----- | ------------------ | ---------------------------------------------------------- | ------- |
| 1     | `20261208021027`   | `intracom_core_persistence_cp_intracom_native_01a`         | Applied |
| 2     | `20261208021107`   | `intracom_core_read_cp_intracom_native_01a`                | Applied |
| 3     | `20261208024009`   | `intracom_signed_rpc_cp_intracom_native_01a`               | Applied |
| 4     | `20261208024123`   | `intracom_directory_reconciliation_cp_intracom_native_01a` | Applied |
| 5     | `20261208024930`   | `intracom_ga_canonical_identity_cp_intracom_native_01a`    | Applied |

### Production directory projection

- 43 active Work Management identities, all uniquely joined by UUID.
- 41 TimeTracker department assignments; one DDA fallback; one unassigned identity.
- Department projection: ENG 21, ML 5, HR 4, IT 3, FIN 3, SALES 2, GA 1, OJT_PENDING 3, unassigned 1.
- The TimeTracker General Administration catalog entry produces the canonical INTRACOM department ID `GA`.
- The legacy DDA General Administration UUID row remains unchanged, has zero active people, and is excluded from the INTRACOM view when the TimeTracker catalog provides the canonical GA entry.
- The DDA fallback path maps a General Administration DDA person to `GA` when the TimeTracker catalog confirms that department. Other DDA fallback mappings remain unchanged.
- No DDA or TimeTracker source rows were modified. No company or office values were invented.

### Backend contract and grants

- Six private persistence tables and twelve internal read/lifecycle functions from M1–M2.
- Two INTRACOM grant tables from M3, both RLS-enabled.
- Six public security-invoker RPC wrappers, executable by authenticated users through the signed CRM session boundary.
- Two directory views from M4–M5.
- Zero direct authenticated table privileges on the grant tables.
- Zero seeded department grants and zero seeded group grants. No department moderator, backup, group moderator, HR/IT restricted-access or reporting grants were inferred.
- Zero production threads and zero production replies.
- `INTRACOM_NATIVE_ENABLED=false`; production UI remains in the labelled synthetic demonstration mode pending the separate operational activation gate.

### Verification

- INTRACOM disposable PostgreSQL 17, two-session GoTrue and Chromium workflow `47973724870`: passed.
- M45 historical replay workflow `47970911095`: passed on the prior source-aligned baseline; rerun against this final migration manifest before merge.
- Isolated Inventory workflow `47970911087`: passed on the prior source-aligned baseline; rerun against this final migration manifest before merge.
- No training, gradient descent, model-parameter update or training dependency was introduced.

### CP-INTRACOM-NATIVE-01A.1 — Ordinary posting roster and controlled native activation

**Production database milestones M1–M2: VERIFIED.** The TimeTracker-first Work Management projection matched 35/35 approved unique UUIDs with no department mismatches. Production migration `20261208135043` applied exactly 35 ordinary department grants: ENG 21, FIN 3, GA 1, IT 3, ML 5, SALES 2.

The post-activation readback confirmed:

- 35 department grants with `can_post=true`.
- Zero department moderator grants.
- Zero group moderator or Management reporting grants.
- Zero HR grants.
- Zero grants for OJT_PENDING or unassigned identities.
- Zero IT identities with HR read access.
- No production discussion or reply test records.

The React host release candidate sets `INTRACOM_NATIVE_ENABLED=true` and uses the new cache key `cp-intracom-native-01a1-20261208`. The six signed RPC contracts and existing CRM roles remain unchanged. Disposable GoTrue acceptance now explicitly verifies that an ordinary account can create only in its assigned department, can read/reply to group-visible discussions, and cannot use moderator or reporting actions.

**M3–M5:** Candidate PostgreSQL/GoTrue/Chromium checks and the mainline Cloudflare Worker deployment/hosted asset verification are the remaining release gates. HR/IT restricted cross-access, department moderators/backups, group moderators, and reporting remain separate explicit assignments.
