# CP-PL-PDE-01H-UAT.2C.1 — inactive native intake candidate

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
