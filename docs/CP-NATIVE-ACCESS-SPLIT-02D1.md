# CP-NATIVE-ACCESS-SPLIT-02D.1 — Controlled activation and lifecycle certification (OPEN)

Date: 2026-11-30

## Authorized production activation

Approved source: `sql/cp-native-access-split-02d-domain-contract-candidate.sql`.
Git blob `1b61ba8b168aaa1da7b793703c06e632092cc3bf`, 11,678 bytes,
SHA-256 `2d5e6ceb223b37bca5a85289bc34a467e2b6ecd6206e86ce4f7674cd89c363bb`.

Supabase applied the exact source as migration `20261130082218_cp_native_access_split_02d_domain_contract`.
Both new RPCs and both signed capability markers were verified in production.
Authenticated execution is present and anonymous execution is absent.
The exact source and forward manifest were registered in
[e9c4b1017206f152342d3d802441a5fd0f380a7f](https://github.com/wass-psti/APSYNTRACRM/commit/e9c4b1017206f152342d3d802441a5fd0f380a7f).
Registered migration blob independently equals the approved candidate blob.

- [Full CRM validation](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46381296455): all eight jobs passed.
- [Exact revision production delivery](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46381509561/job/141721744531): passed; version `2a991ed6-eddb-4b67-b4b9-f0a17f71cd79`, 17/17 hosted byte comparisons, 222 baseline and 150 forward migration SHA-256 comparisons.
- All twelve workflows observed for the migration registration revision succeeded.

## Controlled signed production acceptance

The explicitly approved existing disabled QA identity was temporarily activated
in Work Management only, retaining Employee platform role and its other inactive
workspace membership. No credential reset, auth claim simulation or token
extraction was used. The actual signed CRM administrator session performed
the operations in a dedicated Chromium tab. The fixture had no signed QA session.

| Application | Grant | Revoke | Restore | Role after restore |
| --- | --- | --- | --- | --- |
| TimeTracker | PASS | PASS | PASS | Employee |
| FuelTrack+ | PASS | PASS | PASS | User |
| TradeLink | PASS | PASS | PASS | User |
| Toolbox | PASS | PASS | PASS | employee |
| Fund Released Tracker | PASS | PASS | PASS | REQUESTOR |
| FuelTrans | PASS | PASS | PASS | local_l2_support |
| Order Intake | PASS | PASS | PASS | User |
| Tool Traceability | PASS | PASS | PASS | LOGISTICS |
| Material Request Hub | PASS | PASS | PASS | REQUESTOR |
| APS AIMS | PASS | PASS | PASS | Viewer |
| Employee Evaluation | PASS | PASS | PASS | employee |
| Charter Navigator | PASS | PASS | PASS | user |

Each of the three twelve-pair batches displayed twelve Saved & verified results.
Independent source membership readback confirmed all roles and states.
First-time grants used the registered defaults; Tool Traceability retained its
original Logistics role. While revoked, Toolbox viewer changed to employee and
FuelTrans viewer changed to local_l2_support without changing access; FuelTrans
retained raw enabled=false and status=inactive. Both persisted through restoration.
The ordinary FuelTrans individual revoke also passed.

The attempted native FuelTrans User Directory client-role save did not persist.
The browser probe reported no onsubmit property in its execution context, but
source inspection shows the app has a document proxy scoped to its mounted root.
Therefore a missing shadow-root binding is not established as the root cause.
The normal confirmation/submit path must be checked with a genuine interactive
browser; do not remove the confirmation or bypass existing domain validation.
An explicitly authorized, guarded QA-only SQL fixture update then set the
existing disabled FuelTrans membership to unioil / UNIOIL, preserving inactivity.
The central signed individual grant, revoke, restore and final revoke each
succeeded. Four production audit receipts proved both role and client code
retained, and active/inactive plus enabled state toggled correctly.
The SQL fixture preparation is not claimed as successful native editor acceptance.

## Effective-entry findings

The explicit-target read-only shared resolver `public.has_module_access`
returned true for eight of twelve granted source memberships and false for
FuelTrans, Toolbox, Material Request Hub and Tool Traceability. After revoke,
all twelve returned false. These results are not genuine signed QA route tests.

Deployed `apsyntra_scoped_module_role` only handles FRT source membership,
the six scoped-role table and legacy global rows; it omits the four domain
membership sources. The separate signed `apsyntra_crm_my_effective_access`
projection already reads MRH, Toolbox and Tool Traceability source memberships
directly, and ordinary FuelTrans source memberships with mapped role labels.
It excludes FuelTrans rows with non-null client_code. Therefore do not infer
all four routes fail merely from the shared resolver. FuelTrans's deployed
`private.fueltrans_crm_access` specifically calls has_module_access and
requires existing board access for its canonical active board. The QA had no
initial board membership, and the existing automatic board sync covers only
TimeTracker, Fund Tracker, FuelTrack+ and TradeLink. Investigate grant-side
FuelTrans board prerequisite using the existing exact-board lifecycle and
preserve domain-client isolation and the CRM explicit role ceiling.
Do not add a generic permission override or blanket board grant.
No unapproved additional production migration was applied.

## Fixture cleanup (VERIFIED)

Final batch revoke had eleven Saved & verified results and one Unchanged
(FuelTrans already revoked). Independent DB readback found all twelve disabled.
A guarded transaction restored the original disabled employee profile,
original profile revision, two inactive workspace memberships and exact original
Tool Traceability LOGISTICS membership (enabled=false, status=disabled,
original created/updated timestamps and assigned_by). Eleven newly created
application-membership rows were removed. The original Tool Traceability row
was not removed. There were zero board/provision rows and zero QA sessions.
Final independent readback: zero nonbaseline rows, two workspace rows, zero
active workspace rows, exactly one original Tool Traceability row, zero sessions,
50 retained applied central audit records. Dedicated test tab closed.
No operational employee or business data used as fixtures.

## Remaining gates

- Genuine signed QA entry and denial remain blocked by lack of an available
  ordinary QA sign-in. The synthetic test address cannot be assumed to have
  a usable mailbox. Obtain an existing signed QA session or explicit permission
  for supported temporary credential reset limited to this fixture; no
  credential changes were performed in 02D.1.
- Resolve the effective-entry discrepancies using existing domain sources,
  legacy compatibility, role-ceiling mapping, board prerequisites and RLS;
  test narrowly before obtaining explicit approval for any new migration.
- Certify the native FuelTrans User Directory save and reconcile redundant
  access controls only after effective central replacement is certified.
- Final end-to-end initiative closure remains pending. Do not repeat
  verified signed membership persistence or the already accepted twelve UI
  interfaces as independent development initiatives.

No new training, model parameter changes, unrelated authority changes or local
repository setup occurred.
