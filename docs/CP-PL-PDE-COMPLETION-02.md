# CP-PL-PDE-COMPLETION-02 — RFQ baseline reconciliation (M1)

## Evidence captured 2026-12-10

CRM public main inspected: `a79a380371fc490a596f0edcb3846f8b3192ded1`. Original standalone source pinned to `0bddf9e00b3038f471d5ad5f09d8a466973957fb` in wass-psti/Project-Leads-Pre-Design-Engineering. PR #1310 merged at b36040eb0b4903318ddab96c0f8ad8c3ed98bc91. The prior closure document and registered catalog migration 20261210020838 were inspected; the production ledger contains that migration. No production writes were made.

Source references:
- Original: docs/requirements/procurement-01e.md, apps/api/src/modules/commercial/rfq.controller.ts, rfq.dto.ts, rfq.service.ts, native/contract-inventory.json.
- CRM: docs/project-leads-native-operation-trace.json, frontend/apps/ProjectLeads/ProjectLeadsShell.js, Registry.js, native-repository.js, supabase/migration-candidates/project-leads-foundation.sql, project-leads-catalog.sql, project-leads-boq-commercial.sql.
- Live read-only metadata: project_leads.rfqs, rfq_lines and attachments exist; no function with RFQ in its name in public/project_leads. Counts at inspection: 0 RFQs, 0 RFQ lines, 6 leads, 11 BOQ lines. The Supplier RFQs sidebar entry has no route key and is explicitly unavailable. No native RFQ repository methods were found.

## Contract reconciliation

The original procurement package was nonproduction-certified (01E/01E.1); its standalone behavior is a reference, not proof of CRM hosted parity. All 14 RFQ controller operations are classified below. The existing native foundation tables are reusable but do not establish operational RFQ support.

| Original contract | CRM disposition | Target |
| --- | --- | --- |
| availability | Pending | Existing signed commercial capability |
| list | Pending | Scoped registry and detail |
| create | Pending | Selected BOQ lines, one supplier per RFQ; multi-supplier creation transaction |
| update | Pending | Draft-only, expected versions |
| document | Pending | Downloadable original request spreadsheet |
| send | External delivery deferred | Explicit manual issuance, no simulated external success |
| reply | Pending | Sent-only, versioned price/currency/lead time/notes |
| previewImport | Pending | Non-mutating mapped reply preview |
| importReply | Pending | Atomic validated mapped reply import |
| finalize | Pending | Explicit response completion |
| cancel | Pending | Original allowed transitions, retained history |
| compare | Pending | Common-currency item and complete-set totals |
| apply | Pending | Atomic chosen prices, one BOQ revision, optional price history |
| scorecards | Pending | Original supplier metrics, derived from actual RFQs |

## Implementation decisions

- Preserve the original one-supplier-per-RFQ schema; multi-supplier creation produces separate RFQs sharing a lead and selected BOQ lines. Do not add duplicate catalog, supplier, BOQ or RFQ registries.
- Existing signed context and commercial role boundary remain unchanged. Reuse the existing capability/configuration pattern, BOQ decimal/FX calculations, revision transaction tail, quoted TSV parser and supplier-product audit history (including supplier.product.rfq.applied).
- Capture source BOQ line identity/version when drafting; check current lead, RFQ, quote-line and source-line versions at application. Do not silently apply a stale quote or change quantities, engineering text, markup, selling overrides or unrelated lines. Derived selling totals can recalculate under established costing rules.
- Original compare returns converted unit offers, not complete-set totals. Missing FX must remain non-comparable, not zero. Compare extended quantities over an identical selected BOQ set, do not label incomplete suppliers cheapest; use existing currency precision and FX effective-date rules. Keep ties and manual choice.
- Original apply handles one RFQ, may skip stale selected lines and sets APPLIED after a subset. For mixed suppliers, require a single transaction covering selected offers from multiple RFQs, with no duplicate target BOQ line. Reject stale/invalid selected offers atomically; record precisely which lines were applied and preserve unselected offers/history. Define partial application state explicitly without inventing new lifecycle statuses unless necessary.
- Optional catalog synchronization must not replace newer prices or erase supplier SKU or unrelated mapping fields; reuse audited price history. Default off.
- Reuse existing attachment association and certified document transport only if RFQ-specific storage/ownership paths can be qualified. Do not claim uploaded documents work until signed round-trip evidence exists.
- Include overdue indicators and scorecards from original FR-M6/FR-L3, derived on read; no scheduler or live email integration. External provider dispatch remains deferred.
- No production migration/UAT writes without explicit approval; candidate first, disposable DB replay and signed acceptance, then normal release and activation. No paid infrastructure, permission redesign, local setup or model training.

## Roadmap / acceptance

M1: reconcile source, original contracts, existing native and production metadata (this document; 14/14 original RFQ operations classified). M2: inactive SQL candidate for scoped registry, draft batch and lifecycle; prove two suppliers, selected lines, unique numbering, stale rejection, atomic rollback and no changes to existing data. M3: React registry/navigation and BOQ selection; signed responsive create/edit/view acceptance. M4: reply, mapped import preview/commit, generated request and supplier document association; prove persistence, attachment ownership and invalid/duplicate rejection. M5: common-currency item and complete-set totals, tie and missing-FX cases, supplier metrics and manual selection. M6: atomic mixed/single supplier application and optional catalog synchronization; verify one immutable BOQ revision and no unrelated changes, stale/concurrent/retry cases. M7: all applicable focused and regression tests, fresh migration replay, signed browser checks and release qualification. M8: exact candidate authorization, deployment, single migration registration, controlled signed hosted UAT, historical preservation, reconciliation to public main and closure.

This is an evidence/requirements document only. M2–M8 are not implemented or qualified by this change; no runtime behavior or production state changed.

## M2 candidate implementation

Inactive `supabase/migration-candidates/project-leads-rfq.sql` uses the existing tables and two new public invoker RPCs (registry/detail and lifecycle write), with the existing signed commercial check at the private service boundary. Existing RPC definitions are not replaced. Explicit selected source IDs and versions, one supplier per RFQ, atomic multi-supplier creation and a unique request audit reservation prevent duplicate retries. Draft revisions archive previous request lines, retain source/version and header audit snapshots, and never mutate BOQ/lead records. Manual issuance requires a due date and active supplier; the audit identifies manual transport, not external delivery. Cancellation retains rows. M2 does not expose a frontend route or production migration. Disposable tests include injected mid-batch rollback, stale/duplicate inputs, lifecycle, role and original-record preservation, and full replay checks the two added public wrappers against the retained CRM baseline. Actual CI results must be established against the final candidate before merge.

## M2 closure and M3 commencement

M2 corrected revision `6c2455f2bbfceb8e6d2f410db92baa18829a2bf9` qualified: 9/9 applicable checks (Supabase Preview skipped), 38/38 focused tests, RFQ acceptance including injected second-supplier rollback and retry, all 43 candidate public RPCs and full signed CRM replay. PR #1316 merged into public main at `f6490c082df7c1bff14f38259e3bacc2ca895776`; exact SQL blob `5fdb7b1bd449a8827ad6af68e083e4d2d80c2a63` retained. Live read-only checks after merge: 0 RFQs, 0 RFQ lines, 6 leads, 11 BOQ lines, 0 RFQ public routines and 0 COMPLETION-02 migrations. No activation or UAT mutation.

M3 begins with signed native repository methods for bounded listing/detail, capability detection, draft and lifecycle writes and receipt validation. No production capability or route is enabled by this adapter alone. Existing catalog and BOQ reads will supply supplier and source selections. The RFQ capability probe treats only PGRST202 as inactive and does not mask other errors. M3 UI and signed browser acceptance remain pending until qualified.

## M3 React candidate

The native workspace uses the retained signed adapter and checks capability on commercial session entry. Existing supplier masters and paginated BOQ/lead reads are reused. Draft edits and lifecycle mutations use expected revisions; ambiguous save failures require registry reconciliation before a new submission. The disposable signed browser stack now installs the unchanged M2 candidate and exercises two suppliers, selected BOQ items, manual issue, cancellation, second-account readback, reload, responsive viewports and BOQ preservation. Production activation remains prohibited. Final qualification evidence is pending.

## M3 merge and isolated M4.1 preparation

PR #1317 merged public main `a956de4581eb07a3b0ed286a235c605151b62d04` after 15/15 applicable candidate checks, 5,073 passing frontend tests, 43/43 focused tests and signed pagination 27/25/2. The unchanged persistent-profile authentication acceptance passed successor 48461485646. All seven post-merge native and document jobs passed; exact production release 48462202088 and hosted inactive acceptance remain separately gated.

M4.1 candidate adds a single signed reply mutation RPC, existing lead/RFQ lock order, exact decimal strings, omitted/null field semantics, active currency validation, RFQ and line revisions and before/after audit history. No new tables or roles; M2 SQL blob unchanged. Test fixture verifies atomic injected second-row rollback, invalid input, stale/duplicate/foreign/archived rows, source and history preservation. Replay qualifies 44 public wrappers and fingerprints prior 43 definitions/grants. Adapter is not called by the existing UI. Inactive candidate only; no production mutation. M4.1 merge awaits M3 hosted closure and its own successful qualification.

## M4.1 qualified merge and M4.2 candidate

M4.1 PR #1319 merged `dacec72fc542730a6016c9edf00d6e50a201b6bd` after 17 applicable checks, 48 focused tests, 5,080 frontend passes, 44-RPC replay and genuine signed supplier reply acceptance. Exact M2 and M4.1 SQL retained. M4.2 integrates the existing signed reply adapter into RFQ detail. A safe empty-batch capability probe is rejected before any writes by the qualified SQL; only the exact validation response establishes availability, PGRST202 indicates inactive, other failures remain visible. The editor preserves decimal strings, sends changed fields only, clears explicitly, prevents concurrent submissions and requires authoritative reload after stale or uncertain commits. Supplier quotation values and before/after commercial history are shown within RFQ detail. No new database object or dependency. Added signed two-account React acceptance with invalid precision, responsive viewports, duplicate clicks, stale conflicts and lost committed response. Qualification and production delivery pending; no production database mutation.

## M4.2 merge and M4.3 preview candidate

M4.2 PR #1321 qualified with 15/15 applicable checks and merged main `26e08c9580ad24015f1492636edd88aa0a81026f`. M4.1 release 48464281793 verified: 5,080 passes, 979 fingerprints, Worker fd490bb5-8294-4abd-8af0-eadaa498c934. M4.2 hosted release separately tracked. M4.3 reuses bounded BOQ clipboard parsing and original RFQ import mapping (distinct line ID, price, currency required; lead time and note optional), exact decimal text, active currency master and signed current detail read. Preview validates current Sent/header and line revisions without rebasing, diagnoses duplicates, foreign IDs and missing mapped columns, and performs no mutations. Mapped empty price/currency/lead time clears value; mapped note preserves original raw text including empty string; omitted optional columns preserve existing values. No save/commit button or new RPC. M4.4 must independently revalidate at commit. Signed browser tests compare complete disposable RFQ, line, audit and BOQ fingerprints, including stale external updates. Production migration candidates unchanged; no production writes.

## M4.4 atomic import candidate

Builds on M4.3 exact candidate. Uses the existing M4.1 signed reply transaction with independently refreshed currency and RFQ/line revisions, complete batch validation, explicit confirmation and one authoritative mutation. No new SQL or dependency. No automatic rebase or retry; stale and uncertain outcomes require signed detail reload. Tests cover a real injected second-row database failure, currency deactivation after preview, duplicate submission, two-account readback, external revision conflict and lost committed response. The import remains Sent and preserves original BOQ. M4.2/M4.3 delivery and M4.4 qualification gate eventual main merge.

## M4.5 RFQ request document candidate

M4.4 exact corrected candidate qualified in comprehensive workflow 48466472229 (5,090 frontend passes) and dedicated suites. M4.5 reuses the original nine-column RFQ CSV format, existing BOQ clipboard parser, signed RFQ detail and existing PDF engine. PDF and accessible React preview include supplier/lead references, recorded revision/status, requested currency, reply date, request notes and exact line snapshots. CSV and TSV preserve blank response columns and neutralize spreadsheet formulas; no quotation values or commercial audit history are exported. Every download re-reads exact signed scope and refuses changed content/revisions. No SQL, email, storage or production data writes. Tests inspect actual downloaded PDF text, template compatibility and unchanged complete database fingerprints. Merge remains gated on prior hosted closure and exact candidate qualification.

## M4.6 candidate

Reuse polymorphic attachments (ownerType rfq), stored_files and existing audit_logs. Four private RFQ document functions; no new public RPC/table, no changed client functions. Existing scanner, storage, signed session, journal and UI library reused. Signed RFQ revision checked under lock before file metadata commit; unchanged RFQ rows and BOQ, historical file versions and audit association, identical filename/checksum rejection, unknown commit reconciliation. No production activation. Stacked on M4.5; qualify genuine signed gateway and existing client regressions before main merge.

M4.6 first signed-browser candidate failed on the first RFQ upload after all original client-library browser stages passed. Fixed double-escaped digit regex in RFQ revision parameter; retained original upload assertion and added actual HTTP result diagnostic, nonempty BOQ/RFQ line fingerprints, signed sales-estimator readback, stale revision rejection, original-byte retrieval, metadata and journal counts. Corrected candidate must pass before merge.

## M4.7 inactive finalization candidate

Original standalone finalization requires at least one priced line and SENT status. Native signed finalization locks lead and RFQ, verifies expected revision and at least one nonnegative price with active currency, atomically changes status to REPLIED and records server reply timestamp and commercial audit; partial lines and BOQ remain unchanged. Separate additive RPC and safe nonmutating capability probe; explicit confirmation and uncertain-response signed readback. No new table, dependency or production activation. Signed tests cover stale revision, inactive currency, injected audit rollback, partial zero-price response, confirmation cancellation, lost-response recovery and duplicate rejection. Merge gated on prior delivery and exact candidate qualification.

## M4.8 consolidated lifecycle candidate

M4.7 exact corrected candidate passed 17/17 qualification jobs, 67/67 focused and 5,099 frontend tests. M4.8 extends the existing disposable signed document browser stack with all native RFQ candidates and a fixed allowlist of signed RPC calls executed as authenticated after genuine GoTrue session verification. One real RFQ is created through React, downloaded as PDF/CSV/TSV, issued, manually quoted, previewed/imported, associated with two real private file versions and finalized. Independent sales-estimator reload verifies exact bytes/checksums and RFQ revision history after REPLIED. Original BOQ/lead fingerprint and three viewport widths checked. Existing genuine PostgREST and storage suites remain unchanged. No production source or migration candidate changes. Merge after preceding delivery and exact qualification.

M4.8 remediation: signed job 148900815813 passed actual request PDF/CSV/TSV content extraction (PROJECT_LEADS_RFQ_M4_CONSOLIDATED_REQUEST_FILES_PASS), progressed through finalization and historical document byte/checksum readback, then failed document width at 390px. The direct source fixture loaded registry.css but lacked the production `.project-leads-registry` styling scope. Apply that scope only to the consolidated fixture, retain the exact document-width assertion and log measured widths/overflow diagnostics. No production styling, SQL, or dependencies changed. M4.6 successor delivery 48472466538 succeeded with 984 fingerprints, artifact 16366693803, Worker 6802962c-0afd-4ada-9ed8-9f714f368803; signed hosted reload preserved inactive RFQ compatibility. M4.7 merged 56e258d777469eab726b8330645dccdfc99b1c6f; retarget M4.8 to main.

## M4 formal closure and M5.1 comparison candidate

M4 closed 8/8 following user-confirmed fresh hosted reload and independent signed inspection (PR #1329 comment 7575973609). Production 48474914115 passed, 5,099 frontend tests, artifact 16367234021, 984 fingerprints, 44/44 hosted Project Leads assets, Worker 9d1d8c8b-dd3b-443a-8ad0-7678c4aa871d. M5.1 adds one inactive signed read-only comparison RPC; explicit selected common BOQ line IDs and finalized RFQ IDs, current/captured source versions, same established BOQ FX resolver and decimal conventions, independently converted extended totals, ties, missing FX and incomplete/stale offers. Complete-set ranking only when every selected line is comparable. No persistence or BOQ/catalog writes. Selection references retained for M6; no new role, table or dependency. Qualify candidate with genuine GoTrue/PostgREST browser read, existing focused suite and 46-wrapper disposable replay preserving previous 45 definitions. No production activation.

M5.1 exact ranking refinement: rank on unrounded converted values, not display-rounded values; preserve exact and display decimal strings separately. Complete-set totals sum unrounded extended values and round once for presentation. Signed fixture covers three suppliers, a near tie at the display precision, same currency, direct and inverse FX, and a base-currency triangulation path. Test-only FX/currency setup is isolated from production.

## CP-PL-PDE-COMPLETION-02 M5.2 — Side-by-side quotation comparison

Staged RFQ activation and exact registration are verified (PR #1346); user authorized proceeding after hosted navigation/registry acceptance, while independent hosted write-lifecycle evidence remains outstanding. M5.2 adds a read-only React comparison using the existing signed comparison RPC. Select one lead, finalized quotations and common BOQ items; display server-normalized unit and extended prices, exact-ranked ties, complete totals, revision and FX date, missing FX and stale/incomplete states. No client price arithmetic, BOQ mutation, new SQL, role changes or document runtime activation. Qualification includes matrix projection tests and real disposable signed browser comparison at mobile, tablet and desktop widths. Production acceptance remains separate.

## M6.1 — Inactive atomic RFQ application candidate

M5.2 delivery and hosted activation closed (PR #1350 comment 7582181288). Candidate `project-leads-rfq-apply.sql` adds one signed RPC with preview/apply operations; one distinct selected offer per BOQ item, server-authoritative exact original price/currency and expected RFQ, quote-line, BOQ and lead revisions. Deterministic lead-first locks, fresh comparison validation, canonical preview fingerprint, one transaction, one lead revision and immutable BOQ audit snapshot, existing procurement invalidation and price-recorded date convention. APPLIED means at least one selected offer used; unapplied unchanged lines remain eligible, used lines become stale through BOQ revision increment. No automatic catalog synchronization (M6.6 separate), no new table or existing RPC changes, no production activation. Disposable signed browser tests exercise zero-write preview, invalid/duplicate/stale requests, injected second-item rollback, concurrent commits, replay rejection, exact mixed original prices, unselected/engineering/quote-line/catalog preservation and one revision. Full replay qualifies 48 public wrappers and fingerprints preceding 47. Qualification required before merge.

## M6.2 — Native repository and offer selection foundation

M6.1 formally closed 8/8 (PR #1353 comment 7583007046). Existing signed request/session boundary for preview and commit adapters. Capability probe is a deliberately invalid preview; PGRST202 is inactive, exact 22023 rejection is installed, other errors remain visible. Comparison remains read-only when the application RPC is absent. One READY offer per item, six authoritative identity/revision fields, no client pricing; selection/source changes invalidate preview. Reviewed preview uses exact server decimal strings. Commit adapter validates scope and receipt; commit UI remains deferred. No SQL, roles, migration registration or dependency changes. Signed comparison test exercises replacement, preview, invalidation and intercepted absent capability response; M6.1 atomic acceptance remains intact. Qualification required before merge.

## Functional closure priority — CP-PL-PDE-ACTIVATE-ALL

M6.2 closed 8/8: PR #1357 comment 7583803207; 5,180 shared regression passes, 994 hosted fingerprints, Worker 6d182ef1-4ab5-4ca5-8074-8356d75c5ff9. User requests prioritizing every inactive control over optional enhancements. Actual source inventory: five sidebar entries (Knowledge base, Quotes, Projects, Dashboards, Settings), eight lead tabs (Checklist, History, Quotes, Activity, Tasks, Documents, Timeline, Handover); quotation application confirmation and supplier quotation document processing are additional capability gaps. Preserve legitimate form, state and role gating. Do not enable empty views or fake actions. Prioritize closing already qualified native transaction UI, then group remaining work by existing native data/contract dependencies. Documents require approved durable processing/storage host; production migration activation separately gated. Existing trace inventory is historical, not a current completeness count.

M6.3 candidate closes application confirmation: authoritative per-item current/proposed prices, original currency/quantity and normalized extended values, explicit reviewed checkbox, single pending commit, verified receipt, refresh-only retry, stale conflict and rejection handling. Read-only uncertain-outcome reconciliation checks exact selected RFQ audit identities and shared immutable BOQ revision with expected version/operation; missing evidence remains unresolved, never auto-resubmit. Existing SQL and signed roles unchanged. Signed disposable tests cover rollback, duplicate clicks, successful receipt with refresh failure, lost response recovery, and second-session conflict, alongside prior M6.1/M6.2 tests. No production activation. Next closure batch: Checklist, History and Timeline native contracts with real navigation and lifecycle, followed by remaining business workspaces.
