# CP-PL-PDE-01H-UAT.2C.1 — native intake, lifecycle and hosted certification

Source revision: 0bddf9e00b3038f471d5ad5f09d8a466973957fb. Port original leads.service.ts create, matching.ts normalization/similarity and explicit overview fields into the existing private schema and signed wrapper pattern.

- L2 candidate: atomic lead, configured fields, validated client/contact/site, annual numbering (numeric suffix ordering), initial stage history, default checklist, in-app notification preferences, attributed audit.
- L3 candidate: same-client normalized Levenshtein threshold 0.9, five matches, exclusion, advisory duplicate check rather than forced uniqueness of lead name.
- L4 partial: initial multiple assignees and history; replacement/bulk assignment still pending.
- L5 pending: original costing technical review, sent priced quotation, PO/accepted quotation, handover lock, Stuck/Lost prerequisites must be ported before stage mutation.
- L6 partial: explicit noncommercial overview projection, no generic table JSON; edit, complete detail sections and history retrieval still pending.
- L7 pending: production UI not wired to unavailable RPCs.
- L8 pending: disposable fixture and exact cumulative replay added; concurrency stress, full source parity and genuine hosted acceptance still required.

No active migration or production grants/data changed. Candidate is not production activation. Existing 15 RPCs remain untouched. Three candidate public invoker wrappers use the existing signed context and private definer pattern; no additional authorization hierarchy. Original test source used only disposable fixtures; no live test records. No model training.

## Lifecycle candidate

Ports individual versioned edit, assignment replacement and stage changes from the pinned service. Locks the lead before validation and mutation, preserving original role policy, stage gates and audit attribution. Uses original technical review opt-in, quote/BOQ gate, accepted quote or PO, completed handover lock and Stuck/Lost requirements. No direct handover transition. Disposable tests cover edit, stale revision, assignment changes, negative gates and positive costing/stuck/lost, but positive quote/PO and review/handover lock fixtures, concurrent numbering stress, bulk actions, full detail projection and frontend integration remain to qualify. No active production migration.

Additional qualification covers required technical review, unpriced sent quotation denial, positive approved review/priced quotation/accepted quote, completed handover rejection and six concurrent signed lead creations. Still pending independent purchase-order-only positive case and actual hosted acceptance.

## Inactive original lead workspace
Source-adapted Add Lead and 760px drawer, original overview fields and role choices, signed bounded client/contact/site selectors, duplicate review, stage and assignment controls. Lifecycle release flag remains false until the six candidate RPCs are installed and verified. Other detail tabs remain explicitly unavailable; full original detail fidelity and production acceptance are not certified.

Post-merge workflow 48067325899 and frontend candidate 48068134171 reproduced the opt-in technical-review failure: effectiveFrom is stored at millisecond precision but the original candidate compared against a microsecond transaction timestamp, so a freshly rounded setting could appear future-dated. Match the source's current-time semantics at database column precision and assert that a genuinely future setting does not supersede the active required review. No prerequisite was weakened. Requalify the exact candidate before activation.

## Production lifecycle activation

Exact merged revision `4e3b79d3bde403fc23ef3d8d6eea75dc61cbcb00` qualified in workflows 48068589709 and 48069108951. Both approved additive function migrations were applied in dependency order and registered by production Supabase as 20261208132343 and 20261208132404. Production ledger 426 to 428; 57 tables, 21 signed public RPCs, all original 15 function definitions and grants unchanged, all 43 CRM associations unchanged. No business records created. Exact SQL bytes and SHA-256 independently recovered from the merged Git blobs; replay preserved all 5,114 existing CRM blocks. The frontend lifecycle flag remains false until registration qualification and release. Historical replay baseline exclusions are updated only to account for the two later production migration identities; the historical capture itself is unchanged. Genuine signed browser mutation and full original module parity remain pending.

## Final hosted transactional certification — 2026-12-08

PR #1240 registered both already-applied production migrations (merge 0ee7fd4f261d80e750a7185782db446b88ae0d1d; 21/21 workflows and 26 passing PR checks). PR #1241 enabled the lifecycle flag (merge a5a12ddd308fa1e12ef6bdacb59b0c447c89b014). Native and integrated qualification workflows 48071180353, 48071174418 and 48072136501 passed. Artifact 16173495152 independently confirmed 5,114 unchanged CRM replay blocks. The earlier activation manifest remains an immutable historical snapshot.

Production workflow 48072136435: 8/8 jobs passed; 4,969 frontend tests passed, 2 skipped, 0 failed. Worker version cd7f72ac-7054-49c0-932e-5db7e4178457; release artifact 16172889549. Independent archive verification matched all 962 manifest fingerprints and direct hosted retrieval matched all 26 Project Leads and CRM entry assets (including all six fonts). No rollback required.

Genuine hosted Admin session: created exactly one labelled synthetic client and one labelled synthetic lead LD-2026-0001. The client was created on the already deployed client module and reused after lifecycle deployment. Native lead intake generated version 1, New stage, initial assignment and four checklist items. Duplicate review showed the same lead at 100% match; opening it did not create another record. Description edit advanced to version 2. Lead-specific role change and addition of the existing designated test account advanced to version 3, and removal of that test assignee advanced to version 4. Quoted without a sent quotation was rejected, with version 4 retained. Valid Engineering transition advanced to version 5. A complete browser reload and drawer reopening confirmed the edited description, Engineering stage and remaining single Admin assignee.

Independent read-only production verification: five lead audit events, four assignment-history events and two stage-history events all matched the signed actor. One matching lead, one active assignee, 43 CRM account associations, one enabled association and 428 migration identities remained. No migrations reapplied or account access/roles changed. One synthetic client and one synthetic lead remain intentionally labelled; no hard deletion or cleanup was attempted. In-app test-account assignment behavior used the existing native notification path; no external communications initiated.

Genuine hosted drawer geometry at 1022x710, 834x710 and 390x710: widths 760, 760 and 390 respectively; zero horizontally overflowing controls; Save lead, Save assignees, Update stage and Close workspace all scroll-reachable. Original window bounds restored. These are resized desktop-browser viewports, not physical mobile-device tests.

L9.7A–L9.7C transactional acceptance verified for the available production Admin session; original signed role behavior also qualified in disposable tests. Genuine non-Admin role sessions were not exercised because only one association is enabled. No full cross-role hosted certification or original R1–R16 application parity is claimed. The 156-operation trace was reconciled against the pinned standalone inventory without changing any original operation identity, method, path, roles or area. Five lead contracts advanced to implemented-contract and overview to partial; 3 adapted-platform, 12 partial, 16 implemented-contract, 123 pending, 2 deferred. Bulk operations, full lead detail, independent PO-only positive case and original downstream functionality remain open. Continue R7 Clients parity and remaining R8–R16 requirements without treating historical contract classifications as completion percentages. No model training or authorization changes.
