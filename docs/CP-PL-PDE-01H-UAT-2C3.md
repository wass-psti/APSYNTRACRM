# CP-PL-PDE-01H-UAT.2C.3 — client detail completion candidate

Baseline public main 1c19ed6a0cfccbbdcbbc03a81e62ab87a8a9134d; exact hosted application release 92f34e08187f9aa17ffce4eb04b05582460b7a5f. Prior R7 8/9 verified. No production migration or storage changes authorized by this candidate.

## Source reconciliation (R7.6A)
Pinned original apps/web/app/clients/[id]/page.tsx and document-library.tsx at 0bddf9e00b3038f471d5ad5f09d8a466973957fb.
| Source field/section | Native source | Candidate behavior |
|---|---|---|
| Client identity, industry, address, language, notes, version | read_client_detail.client | retained; currency name additive |
| Lead, quote sent/won and count/value win rates, last interaction | existing metrics | unchanged; format dates and exact per-currency totals |
| Contacts count, name, role, email, phone, language, primary and actions | active contacts; bounded records | authoritative count, original primary indicator, existing CRUD |
| Sites count, name, address, coordinates, actions | active sites; bounded records | authoritative count, coordinate pair including zero, existing CRUD |
| Leads count, name/no., type, stage, assignments, updated date | active leads and active lead_assignees joined to users | authoritative count and up to 100 assignees per bounded page record; explicit overflow count |
| Quotes count and rows | active quote revisions linked to active leads | count all revisions distinct from selling KPI; original quote/revision/status/total/currency |
| PO count and rows | active POs linked to active leads | authoritative count, original PO number/date/amount |
| Document library | active library_client attachments + READY scanned stored_files | bounded metadata candidate only; no object keys exposed; no fake upload/download/preview/search |

Read-only production inspection: 43 associations, one enabled; original client v2, lead v5, contact/site/lead/quote/PO counts 0/0/1/0/0, one active lead assignee, zero native document RPCs. Existing function bodies and ACLs reviewed. Candidate CREATE OR REPLACE preserves existing function signatures, signed scope, wrapper grants, return contract IDs and keyset bounds. No migration identity registered or reapplied. UI accepts absence of optional projections on previous production schema without misrepresenting missing counts or assignees.

Original document-library controller/service: client list, upload, download and PDF/image preview apply; catalog matching/association are post-only. Source requires matching PDF/DOCX/XLSX/PNG/JPEG signatures, 5 MiB bound, scanning, extracted text, immutable storage key, SHA-256, atomic filename/category revision lock, attributable audit, cleanup on failed commit and 300-second owner-scoped URLs. Native tables exist but no native RPCs, binary service or qualified scanning/indexing contract was established. Do not mark metadata-only as completed library. Next: qualify private storage/scanner integration and new production activation separately; no public bucket or credential exposure. Full R7 remains open. Desktop Commander account reports zero remote-call allowance; genuine post-deployment browser control requires renewed allowance or user-assisted acceptance. No model-training paths.

## Qualification correction and strengthened acceptance
Initial candidate 7f81dcadac03ab77366e73714953b13545bdb09b failed signed SQL because attachment column kind conflicted with the function parameter. Corrected in 086c22b48a7aa1e7c2b9da426c715729328d76ff using positional parameter $3; corrected signed registry 24/24 and full replay passed in 48087976183 (browser pending at inspection). Initial replay separately failed on occupied disposable inbucket port 54324, not a SQL parity failure. Independently confirmed the original foundation and live stored_files include extractedText; project only the boolean contentIndexed, never raw content or storage keys. Strengthened signed adapter/quote pagination tests and use the existing exact branch allowlist to trigger integrated frontend validation (no main delivery condition change). No production activation. Original owner condition for list permits all four roles for client documents; post-only association/matching remain separate.

## Reconciliation of concurrent public main (2026-12-09)

Exact pre-reconciliation candidate f73bd3ec6dad60e1a9c332d379e3b92f2019839c: native qualification 48088978099 (3/3 including disposable Chromium), integrated 48088965175 (8/8; 4,994 passed, 2 skipped, zero failures), shared Inventory 48088978276 and M45 replay 48088978052 passed. Reconcile thirteen concurrent main commits at fd4b714c664e3a692486e01b4478b60174bcb256, retaining 21 exact main blobs and integrating only additive lines into the two shared files. Requalify combined candidate before merging. No production database changes. Desktop Commander allowance remains zero.
