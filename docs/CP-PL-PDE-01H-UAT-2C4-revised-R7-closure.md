# CP-PL-PDE-01H-UAT.2C.4 — Revised R7 acceptance closure

Date: 2026-12-09. Scope: native client registry/detail in the existing CRM, as explicitly revised by the project owner. This is a documentation-only closure; no new runtime or production database mutation is authorized or implied.

## Scope

Retain client registry/search, detail overview and commercial metrics, contact/site/lead/quote/purchase-order projections, linked lead navigation and filtering, read-only scanned document metadata, refresh/session continuity, responsive presentation and regression preservation. Defer the dedicated production Node processing host, ClamAV service, Poppler extraction, persistent filesystem recovery journal, private binary-processing gateway and its SQL activation (including upload/download/preview/content search). Preserve the previously qualified implementation and its tests unchanged. Do not treat deferred features as operational, remove them or simulate their execution. R8 is not initiated.

## Genuine hosted acceptance

Actual production CRM origin: https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/
Existing Admin session in Chromium on an authorized MacBook Pro; Desktop Commander remote execution restored on both authorized devices. No local application installation, no injected fixture backend, no production record writes. Test actions were actual DOM button clicks and native input events, followed by inspection of rendered output. All fixture data was pre-existing synthetic UAT data.

| Milestone | Evidence | Disposition |
|---|---|---|
| M1 | Owner-directed scope revision above; retained/deferred functionality separated. | Verified |
| M2 | Clients registry: CP-PL-PDE-01H search returned original record; ZZZ-NO-CLIENT-2C4-20261209 returned no records; clearing search restored original row; client opens. | Verified |
| M3 | Client master, overview, commercial metrics and all five record-section views rendered; original PHP/en-PH presentation. | Verified |
| M4 | Contacts/sites/leads/quotes/purchase orders counts 0/0/1/0/0 match production SQL; all five tabs loaded; linked LD-2026-0001 opened at v5, Engineering, assigned estimator; client-scoped filter and remove-filter worked. Existing disposable native acceptance covers populated contact/site/quote/PO relationships and projection. Empty hosted collections are not represented as populated production acceptance. | Verified against retained scope |
| M5 | Refresh client succeeded; actual full browser reload restored Admin session, default All leads view, then reopening original client restored overview and linked data. Selected detail tab is not persisted. | Verified |
| M6 | Load document library returned the correct empty metadata list, with explicit notice that binary upload/download/preview/content search are not connected. Existing disposable metadata qualification retained. | Verified |
| M7 | Measured actual hosted browser viewport desktop 2056x1114, tablet 800x769, mobile-width 390x769 CSS pixels; document client/scroll widths 2041/2041, 785/785, 375/375. Six detail buttons wrapped within available width; mobile-width linked lead section opened. Responsive desktop browser checks, not physical mobile-device acceptance. | Verified |
| M8 | Read-only production invariants and pinned operation inventory reconciled, prior qualified implementation preserved; current main comparison shows no new Project Leads runtime source changes. Retained existing disposable/registry/replay qualification rather than redundant reruns. | Verified for retained scope |
| M9 | This record documents verified retained scope and explicitly deferred production activation. | Revised R7 closure on main registration |

## Retained evidence

- PR #1262 merged at 4b7a6445119e316ca0a2e62d4656425b791c249a; post-merge workflows 48220190658 and 48220190714 successful.
- PR #1265 merged at b8e3524f17d9fc31920f95871a3b1e72e467bfae; integrated workflow 48221182435 and post-merge workflow 48221678080 all three jobs successful. Retain 25/25 RustFS/signature tests, 12/12 actual disposable Supabase/signature tests, six signed-browser groups, PR certification comment 7539425383. These do not demonstrate production binary-service activation.
- Existing native acceptance: supabase/tests/project-leads/acceptance.sql covers populated quotes, purchase orders, contact/site writes and readback; prior registry/replay qualification retained. No new test-suite run claimed for this documentation-only closure.
- Inspected main c9bc9b59fd9a940da67f1eca3ee1bc10937792a7; original projection registration file is byte-identical to candidate (Git blob f8c259726ca2142f23b8fdf2abf54ed3820e2c60).
- Production read-only inspection: ledger 430; projection 20261209021002 registered once, SHA-256 83e304d5b2852eb11f80059c180499c45c5349dcc9ec681eea2d5392d2dd354e; 43 CRM associations/1 enabled; original client version 2; lead version 5; five section counts 0/0/1/0/0; zero active client-library documents; zero new document gateway functions; 11 private buckets/0 public.
- Document gateway SQL remains unchanged, 8641 bytes, SHA-256 9aa995132f28b800361e74f139aa1e35108097215ecfdef079353170b0d6e9ef, Git blob f8209295790a291abeaf85b0de1b943d6d9b9002. Not activated.
- Independently compared all 156 operation identities (ID, method, path, roles, condition/conditions) in docs/project-leads-native-operation-trace.json against standalone source native/contract-inventory.json at 0bddf9e00b3038f471d5ad5f09d8a466973957fb: 156/156 match. Identity preservation does not mean all operations are implemented. No operation classification changed.
- No new infrastructure, permissions, credentials, migrations, model training or production record mutations. Existing public repository, Cloudflare/Supabase architecture and authentication preserved.

## Disposition

R7 closed only against the revised acceptance scope (M1–M9). Historical R7 original scope remains 8/9 verified; its dedicated binary-processing production activation is expressly deferred, not completed. No application-code defect was demonstrated in these retained interactions. No R8 work initiated.
