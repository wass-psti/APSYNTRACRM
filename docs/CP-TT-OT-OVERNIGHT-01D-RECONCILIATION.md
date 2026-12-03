# CP-TT-OT-OVERNIGHT-01D — reconciliation checkpoint

Status: partial implementation / test-first draft. Not production-ready.

- Philippine 12-hour AM/PM display uses the shared formatter for persisted interval rows and the OJT session selector. RPC time values and timestamp storage remain unchanged.
- The disposable signed regression models an approved administrative midnight interval followed by an additional ordinary duration submission. Current duration RPC date validation is expected to reject the regression; the branch must remain unmerged until corrected and verified.
- Preserve duration-first input. Resolve regular overtime using canonical attendance, explicitly place separate intervals in AM/PM when necessary, and reject actual overlaps. Do not infer unrecorded historical times.
- Preserve the existing per-request 30–360 minute rule and existing six-hour automatic cutoff ceiling pending cumulative policy reconciliation. Distinguish ordinary attendance extension from separate administrative or historical requests. Preserve manual entries' non-extension behavior.
- Reconcile unique attendance binding, multiple approved rows, credited-time cutoff, reapproval, withdrawal, and concurrent submission in one verified backend release. Do not simply remove the date guard or sum disjoint elapsed ranges.
- No production data, schema, access policy, repository visibility, or release configuration changes in this checkpoint.
