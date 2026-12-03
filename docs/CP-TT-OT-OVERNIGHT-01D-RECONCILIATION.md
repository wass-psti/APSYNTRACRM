# CP-TT-OT-OVERNIGHT-01D — reconciliation checkpoint

Status: partial implementation / disposable reconciliation candidate. Not production-ready.

- Philippine 12-hour AM/PM display uses the shared formatter for persisted interval rows and the OJT session selector. RPC time values and timestamp storage remain unchanged.
- The disposable signed regression models an approved administrative midnight interval followed by an additional ordinary duration submission. Hosted baseline failed with the actual same-date duplicate exception. The staged SQL candidate now resolves known ordinary attendance intervals, checks explicit administrative ranges in either filing order, and rechecks approval and decision correction. No production migration has been applied.
- Preserve duration-first input. Resolve regular overtime using canonical attendance, explicitly place separate intervals in AM/PM when necessary, and reject actual overlaps. Do not infer unrecorded historical times.
- Preserve the existing per-request 30–360 minute rule and existing six-hour automatic cutoff ceiling pending cumulative policy reconciliation. Distinguish ordinary attendance extension from separate administrative or historical requests. Preserve manual entries' non-extension behavior.
- Reconcile unique attendance binding, multiple approved rows, credited-time cutoff, reapproval, withdrawal, and concurrent submission in one verified backend release. Do not simply remove the date guard or sum disjoint elapsed ranges.
- No production data, schema, access policy, repository visibility, or release configuration changes in this checkpoint.

The staged candidate intentionally preserves one active ordinary employee extension per work date and does not enable multiple automatic extensions or explicit placement UI. Full 01D remains pending, including cumulative worker/attendance binding reconciliation and verified clock-in correction behavior. Existing unbound/unknown historical times retain the conservative fallback.
