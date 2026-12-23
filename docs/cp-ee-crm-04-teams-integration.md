# CP-EE-CRM-04 — Employee Evaluation and Teams integration

## Verified production baseline, 2026-12-04

Five active evaluation employees, all linked to active registered accounts and DDA personnel; three have organizational team memberships, two have none; eight existing organizational teams; three exact recorded-vs-current department differences. Zero stored evaluations at inspection. These counts do not authorize enrollment or data correction.

## Design and acceptance

Reuse the canonical organizational Teams RPC, existing signed TimeTracker assignment reference and exact personnel link (account UUID -> evaluation employee ID). Current department and many-to-many Teams membership are read-only UI projections, never substitutes for DDA evaluation department/criteria, employee participation, supervisor relationships, roles, or historical snapshots. No new tables, dependencies, role/grant changes or training. No automatic enrollment. Directory, personnel selection, GM and supervisor views, assessment preparation use the same current labels and filters. Multiple-team counts are nonadditive. Unknown/unlinked is distinct from verified no team/unassigned. Refresh obtains fresh membership; no writes or local persistence. Existing evaluation payload, scoring, review and snapshots unchanged.

Management fallback uses only existing authorized Teams and personnel RPCs, optional failure leaves evaluation functionality available. The planned scoped server contract returns current organization metadata only for employee IDs already present in the existing evaluation snapshot (no account UUID, no wider roster). Activation requires review/approval because it adds metadata visibility to existing evaluation roles and changes production database functions. Historical team attribution is intentionally not asserted from current membership; a future immutable snapshot change would require explicit semantics and separate approval.

Acceptance: M1 production baseline and identity contract; M2 shared Teams metadata (multi-membership and no team); M3 directory, personnel and evaluator selection integration; M4 scoped supervisor/personal metadata candidate with disposable test and rollback; M5 focused and mainline validation; M6 deployed asset fingerprints and signed production read acceptance; M7 actual scoped roles and functional lifecycle acceptance after approved candidate activation, no production fixture writes. Preserve public main.

## Scoped snapshot candidate

`sql/cp-ee-crm-04-organization-CANDIDATE-NOT-APPLIED.sql` changes only the existing two read functions by adding an optional `organization` object. Guards compare exact inspected production definition digests (employee_evaluation_management_snapshot cfffc5bfcc2a817e36f9f544e27a4d89; employee_evaluation_my_snapshot ba6f93e8c3a975d15dae01cae90a8344). The management projection intersects exact employee IDs already returned by the existing role-scoped snapshot; personal projection contains only the actor's employee record. Active registered account links are checked by workspace membership/profile. No additional account identifiers or roster exposed, no new endpoint or grants. The SQL fixture verifies original JSON equivalence after stripping the added object, multi-membership, unassigned, foreign/unenrolled omission, original authorization, unchanged history, refreshed membership, ACLs and rollback. It uses a disposable auth stub, not real GoTrue. Production activation is not authorized by this candidate commit.

### Reporting continuation

Native A4 individual and selected-roster PDF export reuses the shipped PDF engine on demand. Historical scores and identities are separated by framework and criteria version; current organizational labels are explicitly not historical attribution. Exports are limited to the loaded authorized roster and are canceled if the repository snapshot changes. The browser fixture checks actual PDF download signatures; production evaluation records are not created for testing.
