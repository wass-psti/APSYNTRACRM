# CP-PL-PDE-ACTIVATE-ALL — ACT-01 contract candidate

Baseline: PR #1359 merged 71a7fa10d95ec23813f0b165b5609584b493812b. M6.2 8/8 closed, M6.3 native/document push workflows 48532373049 and 48532373034 passed; shared delivery 48532373080 remains separately gated. Public main retained. Read-only production metadata confirms tasks.startDate, stage_history, lead_assignment_history, site_visits, pre_bid_submissions, quote_follow_ups, calendar_events and leads; no signed Checklist or Timeline endpoint found. No production write or migration activation.

Original source pinned to 0bddf9e00b3038f471d5ad5f09d8a466973957fb:
- leads.service.ts updateTask and getLeadWithinTransaction; lead detail page.
- timeline.service.ts / timeline-workspace.tsx; collaboration-01g J2/J3.
- identity/operation-access.ts: Checklist update admin/sales_estimator/engineer; lead reads all four roles; Timeline list all four; ICS export admin/sales_estimator. Preserve, do not add roles or restrictions.

One inactive SQL candidate adds two signed public invoker wrappers and private service functions, reusing existing tables. Bounded checklist/history/timeline reads, explicit projections (no raw audit or financial fields), complete calendar-export snapshot, deterministic ordering, genuine history names/reasons, deduplicated source events. Checklist status write checks task version, locks lead then task, attributes actor, retains task dates, preserves parent lead version and audits atomically. Original status enum and completion timestamps preserved. No new infrastructure, dependencies, tables, role changes or training.

Qualification: disposable SQL fixture exercises four roles, page counts, actual checklist updates/reopening, independent readback, stale/cross-lead/archived rejection, history, all five timeline source types, deduplication, export and audit. Full CRM replay fingerprints all preceding 48 public RPCs and removes only candidate wrappers for baseline comparison. No tests claimed passed by source creation.

Next: implement React Checklist/History/Timeline together, signed adapter response validation and capability handling. Retain legitimate role/state gates, stage/assignment history, Gantt with actual task dates, Manila calendar, complete ICS export with stable UIDs/escaping. Add genuine signed PostgREST Chromium test across three widths, independent account, reload, conflict and rollback. Qualify exact candidate and obtain separate production migration approval before activating. This contract candidate alone does not activate tabs.

ACT-01 frontend: grouped signed Checklist, History and Timeline workspaces; optional RPC availability probe; complete/reopen and refresh; chronological history; real dated task bars, Manila calendar and authorized full ICS export. Production activation remains separate.

## ACT-01 production activation

PR #1361 merged aa7b4db5f7574c39d469fe72ffe3891d7b9335a8; all four post-merge workflows passed. Approved native progress migration 20261210133505 applied once; ledger 458 -> 459, public RPCs 47 -> 49, all existing Project Leads function definitions and grants preserved. Exact 9577-byte SQL and ledger SHA-256 match c223276b3b750e8c6120a063834584fa20684a88e6265540d689158e36386f85. RFQ apply remains inactive. The December 5 pinned historical baseline excludes this forward migration; native replay installs its candidate once. Hosted acceptance remains pending.

## ACT-01 dated Timeline closure and ACT-02 production acceptance

ACT-01 registration workflow 48559168470 passed. ACT-02 migration 20261210142219 activated once; native Tasks scheduled controlled UAT task December 11–14 on LD-2026-0001. Checklist, actual Gantt, calendar, ICS and Team Workload passed; Activity, Tasks and Timeline passed nine hosted responsive presentations. Both functional packages operational; registration qualification pending. Do not reapply either migration. RFQ apply remains inactive. Next package ACT-03: quote draft, revision, pricing, customer-only content and lifecycle parity; live customer email remains deferred.

### CP-PL-PDE-ACT-03.6 — Native quotation and tender activation

Production SQL 20261211005026 applied exactly once, checksum f4e8974d5146601ce78e86addc5cc6ca73fd8517171af3bb25920f0debcb1cd0; 7 public RPCs and 19 internal functions added, preceding definitions and grants preserved. Hosted Admin draft/registry, customer PDF/DOCX, tender creation/edit and 9 responsive presentations passed. ACT-03 remains open for hosted native tender document functionality because the private gateway is not configured. Live email and scheduler enablement deferred; no unrelated RFQ activation or ACT-01/02 reapplication. Evidence: supabase/migration-candidates/project-leads-act-03-activation-manifest.json.
