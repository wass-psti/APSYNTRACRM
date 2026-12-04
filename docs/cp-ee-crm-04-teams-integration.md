# CP-EE-CRM-04 — Employee Evaluation and Teams integration

## Verified production baseline, 2026-12-04

Five active evaluation employees, all linked to active registered accounts and DDA personnel; three have organizational team memberships, two have none; eight existing organizational teams; three exact recorded-vs-current department differences. Zero stored evaluations at inspection. These counts do not authorize enrollment or data correction.

## Design and acceptance

Reuse the canonical organizational Teams RPC, existing signed TimeTracker assignment reference and exact personnel link (account UUID -> evaluation employee ID). Current department and many-to-many Teams membership are read-only UI projections, never substitutes for DDA evaluation department/criteria, employee participation, supervisor relationships, roles, or historical snapshots. No new tables, dependencies, role/grant changes or training. No automatic enrollment. Directory, personnel selection, GM and supervisor views, assessment preparation use the same current labels and filters. Multiple-team counts are nonadditive. Unknown/unlinked is distinct from verified no team/unassigned. Refresh obtains fresh membership; no writes or local persistence. Existing evaluation payload, scoring, review and snapshots unchanged.

Management fallback uses only existing authorized Teams and personnel RPCs, optional failure leaves evaluation functionality available. The planned scoped server contract returns current organization metadata only for employee IDs already present in the existing evaluation snapshot (no account UUID, no wider roster). Activation requires review/approval because it adds metadata visibility to existing evaluation roles and changes production database functions. Historical team attribution is intentionally not asserted from current membership; a future immutable snapshot change would require explicit semantics and separate approval.

Acceptance: M1 production baseline and identity contract; M2 shared Teams metadata (multi-membership and no team); M3 directory, personnel and evaluator selection integration; M4 scoped supervisor/personal metadata candidate with disposable test and rollback; M5 focused and mainline validation; M6 deployed asset fingerprints and signed production read acceptance; M7 actual scoped roles and functional lifecycle acceptance after approved candidate activation, no production fixture writes. Preserve public main.
