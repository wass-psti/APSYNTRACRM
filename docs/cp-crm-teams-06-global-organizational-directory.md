# CP-CRM-TEAMS-06 — Global organizational directory

Status: initial integration and reconciliation design; global convergence not yet certified.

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
