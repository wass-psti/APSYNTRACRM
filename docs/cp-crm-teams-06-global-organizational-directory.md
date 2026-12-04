# CP-CRM-TEAMS-06 — Global organizational directory

Status: initial integration deployed and accepted; global convergence not yet certified.

## Verified production baseline (read-only, 2026-12-04)

One workspace with organizational teams; 43 active registered users, 41 assigned, 2 unassigned, 8 canonical TimeTracker department catalog records, 0 uncatalogued assignments. Employee Evaluation: 5 active linked records, 3 exact department-value differences. Fund Tracker: 6 enabled linked memberships, 5 exact differences. DDA: 7 department records, 43 personnel records, 39 linked to active registered accounts, 8 differing current reporting department names, 2 DDA catalog names without exact match. Differences are not proof of invalid business data. No identities or production row contents exported.

## Canonical ownership

Teams is the organizational management interface, not a TimeTracker employee view. Retain existing canonical workspace membership/profile UUIDs and audited `private.tt_employee_departments` / `private.tt_department_catalog` storage (no duplicate table). Team membership remains independent. Current department and application-specific reporting, financial and historical classification have separate semantics. Never match by display name or email, infer from team name, auto-enroll, or write existing records on read.

Existing Teams management receives an independently verified roster; existing signed department snapshot and management contract retain their authority. The previous Teams adapter synthesized a full workspace assignment snapshot from a TimeTracker-filtered roster. Use the complete signed assignment response while retaining TimeTracker eligibility for editing. Central shared validator and identity-based projection reused by Teams and both TimeTracker directories. Eligible existing CRM administrators in Employee Evaluation personnel and DDA Employee Setup see the same current Teams department, including explicit unassigned status, through the existing signed RPCs. No new grants, new endpoints, production migrations, or automatic changes. Optional reference failures retain local records without claiming canonical recognition.

## Consumer inventory and convergence plan

| Surface | Existing department meaning | Action / current state |
|---|---|---|
| Teams | current department + independent memberships | complete signed reference and shared validation implemented |
| TimeTracker | employee assignment and department catalog; clock/leave/history | same canonical source; reuse validator; preserve captured historical values, role and OJT behavior |
| Employee Evaluation | DDA personnel links and recorded employee/evaluation department | read-only Teams metadata in authorized personnel editor; linked current directory, filters, write semantics and future evaluation snapshot reconciliation pending |
| Task Traceability / DDA | reporting departments, units, heads, historical activity department IDs | authorized Employee Setup recognition; explicit crosswalk needed before changing reporting hierarchy or writes |
| Fund Tracker | membership department, request department and voucher/cost classification | verified discrepancy; separate current employee display from request/financial routing; no financial data changes |
| INTRACOM | department directory, discussion ownership, publication and audience rules | existing signed RPC directory; inspect department mapping/HR boundaries; do not change audience rules |
| AGT | person department code, personnel classification, labor/task snapshots | catalog inspection confirms separate fields; reconcile identity/classification semantics before changes |
| FM1 Ticketing, FuelTrans, FuelTrack+, TradeLink, Order Intake, Tool Traceability, Toolbox Issues, Material Sourcing, APS AIMS, Charter Navigator, Paseo de Lomboy, TalkBox | no verified requirement to replace roles, customer data, request routing or assignment IDs with departments | audit each consumer and add canonical display/filter only where meaningful; do not create unnecessary new department fields |
| Generic boards / global search / account UI | signed workspace and board membership | retain existing access; determine where current department context adds value |

## Acceptance milestones

1. Inventory production sources and quantify exact differences without writes.
2. One signed full-roster department projection; preserve canonical user IDs and module subsets.
3. Eligible existing management views consume the reference; tests cover scope, duplicate, missing, unassigned, historical and local field preservation.
4. Mainline validation and hosted fingerprints; signed actual-account acceptance of Teams and eligible consumers.
5. Agree on identity crosswalk and ownership semantics for DDA, Employee Evaluation, Fund Tracker, INTRACOM and AGT; distinguish operational/history fields and resolve catalog-name differences.
6. Stage server-side current-department projections for every relevant application using existing authorized scope. No new authority; any required new data visibility or production record changes need separate approval.
7. Validate future department reassignment across relevant modules, refresh, reload, cross-window, history preservation, and ordinary-account behavior; certify whole suite only after coverage complete.

No training loops, new dependencies or authority restrictions. Repository must remain public.

## Additive global self-context candidate
The current production context function exposes identity, workspace, profile, module assignments and revision but no organizational department. Its exact inspected PostgreSQL 17.6 definition MD5 is 7b3cdce3596b480a03279a6622e8117f. A review-only candidate outside migrations adds one optional self-only organizational object to the existing signed context, using the active workspace and actor, with stable catalog ID plus department name (explicit nulls for unassigned). Existing context fields and grants are unchanged; no new role/permission is conferred. The account menu consumes the object only when the existing signed contract includes it; before activation, the extra row remains hidden. SQL fixture validates unchanged prior context, ordinary self-only use, other workspace selection, missing membership, unsigned and unassigned states, grant continuity and rollback. Production activation requires reviewed approval because the change extends current self data visibility beyond TimeTracker and modifies the shared production context function.

Production catalog inspection also found no public intracom_directory_v1 RPC; do not claim native INTRACOM department synchronization until its actual backend contract is activated and accepted.

## Release evidence and remaining checkpoint (2026-12-04)

- Initial runtime revision `781bdbffbdfac13484ee40986de0ab9c7cba75de`: production workflow 47337058400 succeeded; nine inspected hosted files matched SHA-256. Read-only signed Chromium acceptance confirmed Teams 41 assigned / 2 unassigned, Employee Evaluation 39 personnel selection options with current Teams metadata, DDA 43 Employee Setup rows with Teams department metadata. No production records changed.
- Final runtime revision `875ba2567faf0f9b362ba22adfd0505decd17bd3`: principal workflow 47338659256 passed all eight jobs, exact-revision deployment and hosted checks, including INTRACOM runtime. All 15 changed hosted JavaScript files matched GitHub SHA-256 independently. Teams focused workflow 47338027799 passed 36 tests, responsive/stability fixtures and disposable SQL candidate/rollback (`CP_CRM_TEAMS_06_SELF_CONTEXT_PASS`). Employee Evaluation workflow 47337058288 passed all six jobs; DDA workflow 47337806905 passed both jobs. Intermediate fixture import/cluster-role and shell statement-order failures were corrected; no failed release bypass.
- One of 43 registered active users lacks a TimeTracker role and already has a canonical department assignment. Both unassigned users have TimeTracker roles. Existing assignment writer still requires TimeTracker target membership; no roles were added or authority relaxed.
- DDA exact matches: Engineering, Finance and Accounting, Information Technology, Materials and Logistics, Sales and Marketing. HR and Administration is not an exact canonical match for either HR or General Administration; OJT — placement pending is not an exact match for OJT. No mapping or bulk changes applied.
- Production database context candidate remains outside migrations and unapplied. No production database writes, role grants or access expansion. Ordinary users' own-department recognition, board-independent management and remaining app projections are not certified.

### Next: CP-CRM-TEAMS-06A — Board-independent organizational context and module convergence

1. Review/approve only the additive self-context candidate and its production activation; verify exact live baseline, rollback, own-only metadata, assigned/unassigned, ordinary/admin accounts, reload and workspace switching without role changes.
2. Design board-independent department read/write contracts preserving existing administrative boundaries and audit history; explicitly resolve target eligibility without adding TimeTracker membership or broadening authority without approval.
3. Confirm DDA HR/General Administration and OJT crosswalk, Employee Evaluation current-directory/filter semantics, Fund Tracker personal metadata vs financial routing, AGT reporting semantics, and actual INTRACOM backend availability. Preserve historical transactions and app-specific fields.
4. Complete consumer audit for all native applications; add organizational display/filter where relevant, not arbitrary duplicate department fields. Validate a nonproduction department reassignment across relevant applications, then controlled signed production reads and desktop/mobile checks; certify only after remaining gates pass.
