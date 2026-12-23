# CP-CRM-UNIFIED-VISIBILITY-01B — Shared Record Visibility Register

**Assessment baseline:** CP-CRM-UNIFIED-VISIBILITY-ANALYSIS-01A  
**Review date:** 2026-12-13  
**Scope:** 20 application entries; read visibility, not action authority  
**Overall state:** Inventory documented; VIS-01 implemented in a main-based candidate branch; production acceptance pending.

## Baseline reconciliation

- Current public `main` is `33217b9ac82c72c57913b38ab32c6351a58f4108`. It includes the merged shared form-controls foundation (#1500), FuelTrans/Inventory shadow-control integration (#1503), and role-access browser verification (#1504).
- The repository remains public. No mainline merge, production migration, production record mutation, role change or deployment was made for this work.
- Current production `public.fueltrack_v3_read(uuid,integer)` still applies `(v_admin OR r.requested_by = v_user)` to both rows and aggregate counts. An ordinary FuelTrack User therefore receives their own full records only; Admin receives the full board population. This confirms VIS-01 remains applicable at the database contract level.
- Open PR reconciliation:
  - **#1500** (CP-CRM-UI-COMPONENTS-01A) is merged into public main. VIS-01 preserves its shared React Input component and cache epoch.
  - **#1503** (FuelTrans/Inventory shadow controls) and **#1504** (role-access browser verification) are also merged into main.
  - **#1501** is the earlier draft VIS-01 candidate stacked on the former UI foundation branch. It is superseded by PR #1502 and is not merged or deployed.
  - **#1348** (FuelTrack React Requests/Submission) and **#913** (legacy All Requests redesign) remain open but are based on older main revisions and are currently reported non-mergeable. Their overlapping UI work was not cherry-picked.
- The selected signed browser tab currently displays Workspace Member / `admin_general_manager`, CRM role unverified, and Secure session Connecting. It is not sufficient evidence of a verified FuelTrack Admin, creator or non-creator session.

## Finding register

| Finding | Status | Observed vs expected | Root cause / confidence | Affected surfaces | Remaining acceptance |
|---|---|---|---|---|---|
| VIS-01 FuelTrack+ shared request visibility | **IMPLEMENTED-UNVERIFIED** in the main-based VIS-01 candidate (PR #1502) | Production full-read rows and counts remain owner-scoped for ordinary Users; expected shared summaries for authorized same-board readers | Confirmed in current production function definition | FuelTrack All Requests, My Requests, dashboard, global search, signed detail | Disposable CI, field/audience approval, three-role signed comparison, production rollout approval |
| VIS-02 Fund Tracker completeness | **CONFIRMED GAP; NOT IMPLEMENTED** | Safe list caps at 100 per company; expected complete stable paging | Confirmed bounded list contract; cursor design still pending | Fund Tracker register, collaboration, search | More-than-100 synthetic records, exact ID coverage, company isolation, protected-field checks |
| VIS-03 Global Search coverage/freshness | **CONFIRMED GAP; NOT IMPLEMENTED** | Client snapshots are bounded for Project Leads, Inventory and FuelTrack+; expected query-first search beyond first loaded page | Confirmed bounded client search; source-specific query contracts need reconciliation | Global Search plus native registers/details | Search known records beyond old limits, verify matching detail, measure edit-to-search freshness |
| VIS-04 Tool Traceability view selection | **VERIFICATION GAP; ROLE DEFECT NOT CONFIRMED** | My Requests and Traceability Log may appear inconsistent after navigation; expected clear retained view mode | No confirmed role defect; likely view-selection/mode-retention hypothesis | Tool Traceability My Requests and Traceability Log | Same signed roles before/after submit, refresh and return navigation |
| VIS-05 Cross-account synchronization | **PENDING SIGNED ACCEPTANCE** | Same-user tab hints do not prove separate-account delivery; expected authorized views converge without manual refresh | Existing scoped notifications and signed re-reads are available; end-to-end cross-account timing not proven | All shared record surfaces | Separate profiles, create/edit/status/approval/assignment/attachment/archive, disconnect/reconnect and re-login; agree timing target |
| VIS-06 Signed app entry/workspace recovery | **PENDING SIGNED REPRODUCTION** | Employee reload/re-login issue reported; expected cold launch, reload and fresh sign-in restore valid app/workspace context | Entry, membership and action checks need separate signed evidence; access-only must not promote role | Workspace navigation and native app entry | Employee authorized session across cold launch, reload, workspace switch and fresh sign-in |

## 20-application visibility register

The audience descriptions below are the expected scope to verify, not blanket access grants. Where the exact audience is not established by signed evidence, it is explicitly marked pending. Existing action permissions remain unchanged.

| # | Application | Expected shared dataset / audience to verify | Deliberate visibility exceptions | Action boundary to preserve | Signed-test status |
|---:|---|---|---|---|---|
| 1 | FuelTrans Support Portal | Same approved workspace and support-board readers | Private/customer details and attachments remain independently scoped | Existing ticket edit, assign and close roles | Pending |
| 2 | Tool Traceability | Authorized users of the same traceability workspace/board; distinguish shared Traceability Log from personal My Requests | Personal request view and restricted document/attachment data | Existing submit, issue, receive and administrative controls | VIS-04 view-selection comparison pending |
| 3 | Toolbox Issues | Same authorized issue-board audience; preserve linked assignment identity with TalkBox | Private issue details and attachment access remain separately checked | Existing issue ownership, assignment and resolution actions | Not present in selected workspace app sidebar; signed entry/access pending |
| 4 | Fund Tracker | Same company scope and approved company readers | Company isolation, redacted finance fields and protected balances | Owner-only editing and existing finance approval controls | VIS-02 confirmed list cap; signed company comparison pending |
| 5 | FuelTrack+ | Existing FuelTrack Admin/User roles passing the current exact-board and workspace guard | My Requests; full request details, financial values, receipts and attachments; Admin-only audit/activity; analytics retains its existing signed scope | Approval, refueling, completion, receipt and edit permissions unchanged | VIS-01 main-based candidate; signed Admin/creator/peer comparison pending |
| 6 | TradeLink | Same approved workspace/document audience | Draft, assigned and manager-hidden semantics; private document/attachment scope | Existing approval, release and edit controls | Existing scoped tests available; fresh signed parity pending |
| 7 | TimeTracker | Approved shared attendance and overtime populations | Personal clocking, GPS, leave claims and protected HR fields | Existing HR, manager and employee actions | Prior workflow acceptance exists; cross-account population parity pending |
| 8 | Order Intake | Same approved module/workspace order population | Recipient-only notifications, private supplier/customer data and attachments | Existing submit, review, approval and fulfilment actions | Signed mixed-source search/detail parity pending |
| 9 | Employee Evaluation | Only the approved review-round, evaluator and subject audience | Individual evaluation contents, feedback and HR fields must not become workspace-wide by default | Existing evaluator, manager and HR decision controls | Audience decision and signed comparison pending |
| 10 | Charter Navigator | Same authorized charter-board records under equivalent date/status filters | Archived records and protected document fields follow existing rules | Existing charter edit, approve and archive actions | Pending |
| 11 | APS AIMS | Same authorized board/service-record population | Restricted administrative audit and protected service details | Existing assignment, review and administrative actions | Pending |
| 12 | Material Sourcing | Approved shared sourcing registry for the same workspace/board | My Requests, buyer queues, supplier pricing and commercial fields remain scoped | Existing buyer, approver and owner edit controls | Pending signed registry/search/detail parity |
| 13 | WASS/PSTI Inventory | Same company-scoped inventory population | Other-company stock, protected valuation and restricted movement details | Existing inventory receive, issue, adjust and approve actions | Pending signed company comparison |
| 14 | IntraCom Portal | Same approved department/group workspace | HR/IT-restricted areas, private conversations, recipient-only notifications and attachments | Existing department, HR and IT action roles | Prior HR/IT evidence only; broader department parity pending |
| 15 | FM1 Ticketing | Shared ticket queue for approved queue members | Assigned-only work, internal conversations, private attachments and browser-local drafts | Existing assign, update, close and administrative actions | Pending |
| 16 | WorkTracer Portal | Same approved department/workspace tasks and shared team workload | Other departments, private HR fields and personal filters | Existing create, reassign, complete and admin actions | Prior signed same-workspace multi-owner evidence; broader department and reconnect checks pending |
| 17 | Project Leads – Pre-Design Engineering (PDE) | Shared authorized lead/project records | Procurement projections, commercial fields and private native documents retain their existing permission rules | Existing lead, task, quote and tender actions | Confirmed bounded-search gap; signed cross-account/search acceptance pending |
| 18 | Paseo de Lomboy | Public booking availability and authorized management records within their existing separate audiences | Public booking data is not the same as private management data; Grand Raffle participant roster/history/projector state is a nested event workflow, not a 21st CRM app | Existing booking/admin actions and raffle committee controls | Pending signed management comparison; Grand Raffle remains nested under Paseo |
| 19 | TalkBox | Shared issue/task references for the same authorized assignment audience | Conversations, workflow notes, media and attachments remain independently scoped | Existing assignment and workflow actions | Linked to Toolbox Issues assignment identity; signed audience test pending |
| 20 | Chatroom | Messages and files only for members of the same conversation/channel | Private/group membership, recipient-specific read state and attachment access | Existing message, membership and moderation controls | Pending same-conversation multi-account test |

## VIS-01 production approval boundary

The candidate proposes a separate `fueltrack_v3_shared_summary_read` RPC. The exact proposed summary fields are:

- `id`, `kind`, `state`, `revision`
- `requestor_name` sourced from `profiles.display_name` only; email-shaped or missing values become `Member`
- `created_at`, `updated_at`, `is_mine`
- Shared and personal status counts: `total`, `submitted`, `approved`, `rejected`, `refuelingDone`, `completed`
- `hasMore`, `hasMoreMine`, and a bounded limit (maximum 200)

It does **not** return request details, requester UUID, actual amount, fuel liters, receipt number, receipt contents, attachment metadata, decision metadata or other financial fields. The current guard still decides whether the signed caller may read the exact board in the current workspace.

This visibility change exposes shared request IDs, status, display name and timestamps to the existing authorized FuelTrack User audience. That is a new read audience for those fields and requires explicit approval before the candidate is promoted to `supabase/migrations/` or applied to production.

## Synchronization timing

No cross-account timing target has been agreed or certified. The next phase should measure separate-profile convergence and reconnect recovery, then obtain an explicit target before reporting a pass. Same-user tab updates are not accepted as cross-account evidence.

## Progress accounting

- Application inventory: **20/20 entries documented**. This is inventory coverage, not signed verification.
- Finding candidates: **1/6 implemented-unverified** (VIS-01); **0/6 production-accepted**.
- Signed cross-account application verification: **0/20 certified by this assessment**.
