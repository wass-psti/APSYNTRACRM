# CP-NATIVE-ACCESS-SPLIT-02D — Domain contract reconciliation (OPEN)

Date: 2026-11-30

## Scope and retained baseline

CP-02C authenticated twelve-editor and zero-central-selector acceptance is retained.
No general UI reconstruction, role hierarchy, table policy, identity or data migration
was authorized in this checkpoint. All production reads were read-only.

## Candidate and frontend integration

- [Initial isolated candidate](https://github.com/wass-psti/APSYNTRACRM/commit/6f6d86261e70fa1532748ab7624fe200349556c5)
- [Candidate signed snapshot capability advertisement](https://github.com/wass-psti/APSYNTRACRM/commit/90132ba32cd9ac0f0b60e6425b846cc59428b1c6)
- [SQL delimiter correction and passing disposable run](https://github.com/wass-psti/APSYNTRACRM/commit/a9657b025acf31f6e9b092f6c228bd590e532deb)
- [Browser integration and regressions](https://github.com/wass-psti/APSYNTRACRM/commit/e5851d0c06813df978af19e967287047029e7de6)

Exact inactive candidate:
`sql/cp-native-access-split-02d-domain-contract-candidate.sql`,
Git blob `1b61ba8b168aaa1da7b793703c06e632092cc3bf`.
This is not an applied migration and is not registered as one.

The candidate adds a role-only Toolbox setter using the same workspace authority,
row and advisory locks, target protections, role vocabulary and audit tables as
the existing access writer. It preserves enabled state and does not create rows.

The FuelTrans separated setter preserves raw enabled and status for ordinary
role changes. Its client-managed access path retains role and client association
and requires both existing FuelTrans administrator and board-manage authority in
addition to the existing central CRM administrator scope. Pending and suspended
client memberships remain under the existing domain lifecycle workflow rather
than being silently activated. Ordinary first grants and ordinary access changes
continue through the existing writer. No existing RLS, table grants or domain
authority were changed. The new RPCs use the existing checked signed definer
pattern, scoped search path and authenticated-only execution grants.

The existing signed central and FuelTrans snapshots advertise the exact
`cp-native-access-split-02d-v1` marker after candidate activation. The FuelTrans
snapshot additionally advertises the caller's existing domain-access authority
and the raw enabled flag. Browser routing, target planning and receipt checks
only use the new methods when the signed marker and applicable capability are
present. No automatic fallback after a failed new mutation is introduced.

The existing FuelTrans User Directory still has Role, Client, Status and Enabled
controls. These have deliberately not been removed because removing the only
existing domain access path before activated central client-access acceptance
could strand existing functionality. Production inventory found three active
FuelTrans admin memberships, all three with effective CRM admin tier. This does
not certify each signed session's board-manage entitlement. After controlled
activation, reconcile redundant access controls without changing domain-only
administrator authority or domain status management.

## Evidence

- [Initial isolated SQL acceptance](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46377030744/job/141706853896) passed.
- Expanded SQL capability fixture initially failed due malformed dollar-quoted
  delimiters. Source and fixture corrected in a9657b0.
- [Final isolated SQL acceptance](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46378112727) passed: original Toolbox lifecycle, disabled role edit and restore, no-op, stale revision, global shadow preservation, workspace isolation and audits; eight ordinary FuelTrans raw enabled/status combinations; client-managed revoke/restore, metadata retention, existing domain authority checks and suspended status.
- [Full frontend regression and focused assignment contract](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46378576462/job/141711915381): 4,217 tests, 4,216 pass, zero fail, one existing skip; 67/67 focused; four new domain tests pass; lint/build/format pass.
- [Full frontend validation](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46378576499) passed.
- [GitHub Pages](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46378575104) passed.
- Unrelated MRH isolated PostgreSQL socket startup failure
  [run 46378576653](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46378576653)
  resolved by a successful failed-job rerun; no MRH code change.
- [Cloudflare exact hosted release](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46378927728/job/141713236345)
  succeeded for e5851d0; version `08160357-ca86-476e-bc35-8ea2c0f772e0`;
  17/17 byte comparisons passed.
- Signed Chromium read-only acceptance after reload loaded `cp-native-access-split-02d`.
  Individual and batch Native Application Access each had 12 rows and zero role
  selectors. Toolbox role-only editor displayed 37 eligible choices and four
  roles; FuelTrans displayed 38 choices and seven ordinary roles. Both had
  zero access controls. No mutation submitted. Original role configuration
  batch tab restored, zero member/app selections, no open dialog.
- Production read-only preflight: both proposed RPCs absent; all three snapshot
  patch anchors matched; both candidate markers absent. Candidate not activated.

## Isolated fixture baseline (read-only)

One disabled QA-matching account was identified, with an existing auth user,
employee profile, zero stored sessions, zero active workspaces, two inactive
workspace memberships (one Work Management), zero bootstrap or CRM platform
override records, and zero board memberships. It has exactly one retained
application membership: Tool Traceability LOGISTICS, enabled=false,
status=disabled in Work Management. No other source membership or legacy
global assignment was found across the inspected application-role tables.
Identity details are deliberately omitted from this repository evidence.

No account was reactivated, no credential reset performed, and no live
membership or application data changed. The exact existing QA account must be
explicitly approved for temporary activation, and an exact restorable snapshot
must be refreshed immediately before acceptance. Existing row absence is not
equivalent to a disabled newly created row: cleanup of acceptance-created rows
must restore the original semantic membership inventory with audit retained.
Do not change ordinary employee access for testing.

## Outstanding acceptance

- Obtain explicit production activation authorization for the exact candidate
  blob and temporary use of the identified isolated QA account, with only Work
  Management activated and all original fixture states restored.
- Register the applied migration with its actual server version and exact
  source; verify signed capability discovery and production readback.
- Exercise ordinary and client-managed FuelTrans access lifecycle under existing
  authority, preserve client codes and domain status, then remove redundant
  Enabled controls only where the replacement is verified. Keep domain status
  workflow and domain-only authority intact.
- Exercise disabled Toolbox role-only editing without temporary access grants.
- Controlled individual/batch grant/revoke/restore and role retention for all
  twelve applicable modules, genuine signed QA entry/denial, and exact fixture
  restoration including removal of only acceptance-created memberships.
- Formal closure of CP-01/02/02A/02B/02C/02D remains pending.

No production migration, account activation, credential change, or membership
write occurred. No model training or new training dependencies were introduced.
