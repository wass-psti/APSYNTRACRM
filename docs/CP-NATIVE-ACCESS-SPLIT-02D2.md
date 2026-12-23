# CP-NATIVE-ACCESS-SPLIT-02D.2 — Effective application entry (OPEN)

Date: 2026-11-30

Retain CP-02C signed twelve-interface acceptance and CP-02D.1 production
activation, 36/36 signed membership lifecycle mutations, domain role-only and
client-access mutations, and exact QA cleanup. No need to repeat them as
separate development work.

## Demonstrated root causes

The deployed shared `apsyntra_scoped_module_role` omits Toolbox, MRH, Tool
Traceability and FuelTrans source memberships. The signed self-access projection
already resolves the first three but filters out non-null FuelTrans client codes.
FuelTrans requires a verified live session, current workspace, module entitlement
and existing board permission. Its browser adapter independently checks board
view and edit/manage as appropriate. Existing canonical native provisioning
covers only four other applications.

Read-only production inventory: 40 active FuelTrans memberships (36 viewers,
one operator, three platform administrators), one existing canonical board
membership, zero raw items/files/updates, zero client-managed memberships.
All 37 eligible nonadmin rows lack canonical board membership. Two active
FuelTrans users have multiple active workspaces. Their source membership is
workspace-specific, so the legacy global-assignment single-workspace restriction
need not apply to this new source-specific provisioning branch. No changes to
that restriction for the existing four applications. No enabled legacy
Toolbox/ToolTrace global assignments lack an active corresponding source
membership; no enabled legacy FuelTrans/MRH assignments or scoped-six shadows
for these four modules were found.

## Exact inactive candidate

`sql/cp-native-access-split-02d2-effective-entry-candidate.sql`
- Git blob: `8d098e99ab95b3b9e9c8e74c18d6a35beefde8d9`
- Bytes: 23,973
- SHA-256: `f0fe62150dea4da2cc83480bad89ff0d2c80742886878abdaf07aee7a14f8637`
- [Source and isolated fixture commit](https://github.com/wass-psti/APSYNTRACRM/commit/e433e648d76a7cc9b8bb52be31992450662f83c4)
- Five exact live function-definition MD5 guards matched at final preactivation
  inspection. New RPC absent in production; no activation in this checkpoint.

The candidate reuses source membership authority (including disabled/absent
state), preserves legacy handling for other modules and existing CRM explicit
role ceiling, and maps valid FuelTrans roles to existing Admin/Viewer/User
projection vocabulary without modifying stored native roles or client codes.
Client-role/code correspondence follows the existing domain validation.

It extends the existing private board-provision provenance constraint and
canonical sync to FuelTrans, using only managed viewer rows on the exact
Work Management board. Manual memberships and their revision semantics remain
independent. A bounded active-source backfill would currently create an
estimated 37 viewer memberships; this is a production permission/data change
requiring explicit approval. No new generic board editor or manager grant.

For the existing restrictive FuelTrans edit gate only, a current
provenance-managed viewer with an active non-viewer domain role may use
domain-authorized edit operations without becoming a generic board editor.
Generic board manage, manually granted viewer rights, explicit CRM ceiling,
session checks, client-role policy expressions and Storage RLS remain unchanged.
The public signed self-only native edit receipt invokes the same private gate.
There is no arbitrary-user argument or mutation function in the receipt.
The candidate does not create raw board operational content; the current
canonical board is an empty native application container. Production activation
must recheck this inventory; raw board viewer access is not a replacement for
client-specific ticket isolation.

## Browser integration and acceptance

[Frontend commit](https://github.com/wass-psti/APSYNTRACRM/commit/4e32f28c4af7e87d04bf52ed95284b0fcf1872f9)
extends the FuelTrans adapter for native edits only when the exact
`cp-native-access-split-02d2-v1` workspace-bound receipt is available; the old
board edit path remains unchanged. Missing candidate RPC retains old denial;
other errors are not silently retried. User Directory PATCH receipt checks
workspace, target, role, client, enabled, status and valid revision.
No access-control UI was removed before effective-entry certification.

[Disposable DB](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46388642136/job/141745237552):
original client entry/projection failure reproduced; twelve grant projections,
four revoked source shadows, viewer and operator native capabilities, client
mapping, workspace/session/ceiling checks, canonical viewer provenance,
manual grants and client-specific permissive/restrictive RLS intersection passed.
The test uses actual pre-change production function definitions with synthetic
tables and auth settings only inside disposable PostgreSQL, not real GoTrue
sessions. No production login or data mutation is claimed.

[Full frontend](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46389226115):
8/8 jobs, 4,221 tests, 4,220 pass, zero failures, one existing skip.
[Mounted browser acceptance](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46389563807/job/141748315135):
13/13 focused tests and actual Chromium mounted Shadow DOM handler, cancel,
confirm, exact revision/target, disabled client-role preservation, stale write,
fresh admin denial. Initial browser run failed because ubuntu-latest became
26.04 unsupported by locked Playwright 1.56.1; the dedicated workflow was pinned
to Ubuntu 24.04. No application dependency change. The prior production
missing-handler hypothesis was not reproduced; no speculative rewrite performed.
Production User Directory submit/readback remains a separate gate.

## Remaining gates and fixture safety

Exact read-only QA baseline reconfirmed: disabled employee, zero active
workspaces, two inactive workspace rows, zero sessions, one retained disabled
Tool Traceability LOGISTICS membership, zero FuelTrans and provision rows.
No QA account, membership, credentials or operational data changed in 02D.2.
Do not activate the fixture before the new backend is approved and ready.
No genuine signed production QA session is available; use an existing legitimate
QA sign-in or obtain explicit authorization for supported temporary test-account
credential setup. Never forge auth claims, extract a secret, or impersonate an
employee.

Next: exact candidate production approval and migration registration, live
canonical board/provenance readback, genuine signed QA entry/revocation for
all twelve modules and ordinary/client FuelTrans roles, normal User Directory
save with confirmation, then remove redundant access controls while preserving
domain status and role/client editing; restore all QA state and terminate QA
sessions. No broader role hierarchy, generic board manage privileges, new
dependencies, training loops or unrelated application changes introduced.


## Post-validation canonical route inspection and deployed frontend

Cloudflare production run [46390324022 / 141751143481](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46390324022/job/141751143481) deployed revision `8604e7b67e7e38763a35dd6a981559f483ffb6a5`, Worker version `98011b4b-d438-459d-a102-a2e1d5ae7e44`. All 22 hosted byte comparisons passed; the separate authenticated runtime gate remains open.

Additional source inspection shows TalkBox relies on `findTalkBoxBoard(state.boards, ...)` and `loadBoard`, Material Sourcing uses `loadBoard(MATERIAL_SOURCING_BOARD_ID, 'sourcing')`, and APS AIMS, Employee Evaluation and Charter Navigator use board routes. The production `wm_list_boards` and `wm_get_board_shell` paths require existing board visibility; the existing native provisioning helper covers only four earlier modules and this candidate extends FuelTrans only. Therefore 12/12 entitlement parity does not certify all 12 browser routes. Read-only counts on the five exact canonical boards: Toolbox Issues 0 raw items / 2 board members; APS AIMS 0 / 1; Employee Evaluation 0 / 1; Charter Navigator 0 / 2; Material Request Hub 7 / 2. Do not grant blanket generic board access, especially to populated MRH; verify its existing role-specific read/write and commercial field contracts. Do not confuse legacy TalkBox or other boards with the canonical application containers. Resolve these remaining route prerequisites in the next scoped checkpoint before final signed QA certification. No additional production permissions or data were changed. Existing candidate blob and tests remain unchanged.
