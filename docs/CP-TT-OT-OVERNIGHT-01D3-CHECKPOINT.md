# CP-TT-OT-OVERNIGHT-01D.3 — Reconciliation checkpoint

Status: draft; advisory UI candidate only. No production activation.

Baseline observed 2026-12-05:
- main 6de6cb4a908153348e54d288cdd8ec47607f906a; original PR #1082 head b7abd23deffffde87a837d466712a835f5878762; 263 main-only commits and 8 PR-only commits.
- Live schema: both duration RPCs retain active-date checks; worker selects one request. Existing direct attendance uniqueness and cutoff ceiling remain release dependencies. Do not replay the superseded 01D SQL.
- Advisory previews use already-authorized rows for the exact selected owner and work date; they count submitted and approved separately, do not calculate payable credit, do not infer overlaps, and do not change filing eligibility. They are not a substitute for authoritative conflict validation. No personnel data or production records included.

Next gate: reconcile current main into the existing PR, preserve the newer OJT roster and avatars, and port valid interval placement code without restoring old policies. Implement atomic conflict/reconciliation and request-keyed attendance allocation against the exact current schema. Preserve duration-only first filing; require verified placement or explicit authorized correction for ambiguous historical records. Do not manufacture historical intervals, silently add a daily aggregate cap, or automatically credit unverified overtime. Keep individual exact-minute bounds separate from cumulative attendance cutoff; verify applicable aggregate policy with actual attendance and worker behavior. Test signed filing, approval, correction, rejection, deletion, reopening, concurrent requests, cross-midnight boundaries, and full replay. All mandatory CI and deployment gates must pass before merge or activation.

Mainline integration: ported all candidate hunks onto the exact inspected main tree; explicitly reconciled avatar rendering, the signed employee/OJT roster, and the OJT duration-only RPC. Placement controls are hidden and cleared for interns. The previous PR head is retained as a parent. This does not certify the cumulative backend or hosted workflows.
