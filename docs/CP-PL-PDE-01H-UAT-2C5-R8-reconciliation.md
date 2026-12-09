# CP-PL-PDE-01H-UAT.2C.5 — R8 Engineering and BOQ reconciliation

Date: 2026-12-09. Revised R7 closure retained at de03e8035e4a996c3b346bde444e45f8da31860c. R8 is authorized; this document establishes its implementation baseline, not runtime completion.

## Authoritative evidence

Pinned source: wass-psti/Project-Leads-Pre-Design-Engineering@0bddf9e00b3038f471d5ad5f09d8a466973957fb. Compared all 156 native trace identities with the pinned inventory, including ID, method, path, roles, condition and conditions: 156/156 matched. Existing classification counts unchanged: 16 implemented-contract, 12 partial, 3 adapted-platform, 123 pending, 2 deferred. These are coverage classifications, not completion percentages. R8 core comprises 10 engineering and 13 BOQ operations; three adjacent site-visit photo operations require an explicit dependency disposition (26 total mapped). All 26 are currently pending in the native trace.

Source anchors:
- apps/api/src/modules/engineering/engineering.controller.ts blob 2de51f13457cb8c3c660a6ca02ccde240de1ca44
- apps/api/src/modules/engineering/engineering.dto.ts blob 90b27868a4edd6f17166702837d8e675dc3114cd
- apps/api/src/modules/engineering/engineering.service.ts blob bfede607a24bd5b158c80126c83786fd32c4aa98
- apps/api/src/modules/engineering/engineering.integration.spec.ts blob 5a4163f8919ce69f8067b41bca5363bea05c72e8 (FR-E1–E6)
- apps/api/src/modules/engineering/technical-review.ts
- apps/api/src/modules/commercial/boq.dto.ts blob fc3e127f695bf2e9239475bbee98af93977b8cd4
- apps/api/src/modules/commercial/boq-helpers.ts blob 435e387e2bfb39a528e1928e4a8bc6a44f9d249d
- apps/api/src/modules/commercial/boq.service.ts blob a63a371b821baa738b2078377a46b19272a48323
- apps/api/src/modules/commercial/boq.integration.spec.ts blob 7814ef01b9ce7f99d81064286ec331cb34289a2f

Genuine hosted Admin inspection through Desktop Commander on authorized MacBook Pro: opened original synthetic client's linked lead LD-2026-0001. Overview active; Engineering and BOQ render disabled SPAN elements titled Native integration pending, along with eight other downstream sections. Native LeadDrawer.js confirms noninteractive placeholders. Do not expose functional tabs before a qualified contract exists.

Read-only production inspection: ledger 430, 43 associations/1 enabled, original lead v5/client v2, seven active discipline templates. Existing tables confirmed: leads, discipline_templates, engineering_register_items, site_visits, design_deliverables, settings, boq_lines, fx_rates, currencies, attachments, stored_files, audit_logs. Function-name inventory found no engineering/BOQ-named native RPC/helper. This is a targeted inventory, not proof of absence of every possible generic helper. Reuse existing schema; no production DDL or record mutation.

## Operation reconciliation

| Slice | Original operation identity | Method / path | Existing roles/condition | Native status |
|---|---|---|---|---|
| E1 | EngineeringController_getWorkspace | GET `/api/v1/leads/{leadId}/engineering` | admin, sales_estimator, engineer | pending |
| E2 | EngineeringController_saveBrief | PATCH `/api/v1/leads/{leadId}/engineering/brief` | admin, sales_estimator, engineer | pending |
| E3 | EngineeringController_applyTemplate | POST `/api/v1/leads/{leadId}/engineering/template` | admin, sales_estimator, engineer | pending |
| E4 | EngineeringController_createRegister | POST `/api/v1/leads/{leadId}/engineering/register` | admin, sales_estimator, engineer | pending |
| E4 | EngineeringController_updateRegister | PATCH `/api/v1/leads/{leadId}/engineering/register/{id}` | admin, sales_estimator, engineer | pending |
| E5 | EngineeringController_createVisit | POST `/api/v1/leads/{leadId}/engineering/site-visits` | admin, sales_estimator, engineer | pending |
| E5 | EngineeringController_updateVisit | PATCH `/api/v1/leads/{leadId}/engineering/site-visits/{id}` | admin, sales_estimator, engineer | pending |
| E6 | EngineeringController_createDeliverable | POST `/api/v1/leads/{leadId}/engineering/deliverables` | admin, sales_estimator, engineer | pending |
| E6 | EngineeringController_updateDeliverable | PATCH `/api/v1/leads/{leadId}/engineering/deliverables/{id}` | admin, sales_estimator, engineer | pending |
| E6 | EngineeringController_saveReviewPolicy | PATCH `/api/v1/leads/{leadId}/engineering/review-policy` | admin | pending |
| P1 | SitePhotosController_list | GET `/api/v1/leads/{leadId}/engineering/site-visits/{visitId}/photos` | admin, sales_estimator, engineer | pending |
| P2 | SitePhotosController_upload | POST `/api/v1/leads/{leadId}/engineering/site-visits/{visitId}/photos` | admin, sales_estimator, engineer | pending |
| P2 | SitePhotosController_download | GET `/api/v1/leads/{leadId}/engineering/site-visits/{visitId}/photos/{attachmentId}/download` | admin, sales_estimator, engineer | pending |
| B1 | BoqController_get | GET `/api/v1/leads/{leadId}/boq` | admin, sales_estimator, engineer, viewer | pending |
| B5 | BoqController_addCatalogProduct | POST `/api/v1/leads/{leadId}/boq/catalog` | admin, sales_estimator | pending |
| B2 | BoqController_create | POST `/api/v1/leads/{leadId}/boq/lines` | admin, sales_estimator | pending |
| B2 | BoqController_update | PATCH `/api/v1/leads/{leadId}/boq/lines/{lineId}` | admin, sales_estimator, engineer; engineer-note-only | pending |
| B2 | BoqController_archive | POST `/api/v1/leads/{leadId}/boq/lines/{lineId}/archive` | admin, sales_estimator | pending |
| B2 | BoqController_reorder | PUT `/api/v1/leads/{leadId}/boq/order` | admin, sales_estimator | pending |
| B3 | BoqController_currency | PATCH `/api/v1/leads/{leadId}/boq/currency` | admin, sales_estimator | pending |
| B4 | BoqController_preview | POST `/api/v1/leads/{leadId}/boq/import/preview` | admin, sales_estimator | pending |
| B4 | BoqController_importRows | POST `/api/v1/leads/{leadId}/boq/import` | admin, sales_estimator | pending |
| B4 | BoqController_clone | POST `/api/v1/leads/{leadId}/boq/clone` | admin, sales_estimator | pending |
| B1 | BoqController_history | GET `/api/v1/leads/{leadId}/boq/history` | admin, sales_estimator, engineer, viewer | pending |
| B3 | BoqController_fx | POST `/api/v1/leads/{leadId}/boq/fx` | admin | pending |
| B3 | BoqController_configuration | POST `/api/v1/leads/{leadId}/boq/configuration` | admin | pending |

## Implementation sequence and acceptance gates

| Slice | Required functionality | Measurable acceptance |
|---|---|---|
| E1 | Signed engineering workspace read: brief, seven templates, register, visits, deliverables, technical review, progress. | Original six response groups; nine requirements counted correctly; authoritative full counts; bounded related data with explicit pagination if needed; correct empty and populated states; original three roles; cross-lead and archived-record behavior; native browser tab only after contract qualification. |
| E2 | Structured brief save. | Preserve intake objectives/scope; standards, site conditions, DI/DO/AI/AO (0–1,000,000 integers), deduplicated protocols (max 40), power/environment; expected version, concurrent stale conflict and signed attributable audit. |
| E3 | Seven discipline templates. | Active template selection, additive case-insensitive idempotent questions, existing register preserved, no automatic BOQ overwrite. |
| E4 | Assumption/risk/open-question register. | Create/update all three kinds and four statuses, owner/due date/resolution time, optimistic revision, scoped records/audit. |
| E5 | Site visit lifecycle. | Schedule/status/findings, up to 60 checklist entries and 20 HTTPS photo references per original DTO, completed timestamp, stale revision. Photo binary handling tracked independently. |
| E6 | Deliverables and opt-in technical review. | Draft/review/approved/rejected lifecycle; active designated lead-engineer review; changed revision resets review; admin-only original policy; default costing gate unchanged, opt-in gate preserved and resubmission works. |
| P1 | Native site-photo metadata review. | Verify existing owner-linked metadata contract and original listing fields; preserve scope, no simulated scan or download. |
| P2 | Site-photo upload/download dependency. | Assess original scanner/immutable binary path against explicitly excluded R7 processing infrastructure; defer that dependency unless a compatible approved native approach is established. Do not assume new blanket exclusion of all site-photo features. No provisioning or disabled scanner substitute. |
| B1 | BOQ read and revision history. | Commercial/ordinary source projections; authoritative quantities and totals; exact decimal representation; immutable revision snapshots sourced from audit history. |
| B2 | Manual lines and reorder. | Positive quantity, nonnegative price, zero distinct from missing, original note flag, section/model/unit; create/edit/archive/reorder, both lead and line versions, concurrent writes; Engineer note-only condition. |
| B3 | Currency, FX and costing configuration. | Effective dated rates, original rounding/minor units, pending/missing-FX distinction, default markup 35 and stale age 90 only where source uses defaults; admin settings; retain issued quote snapshots; no production configuration changes without approval. |
| B4 | Excel paste and clone. | Original quoted TSV parser, distinct required mapping, 1–200 data rows / max 80 columns, atomic import, independent cloned lines, explicit include-prices behavior and price age preservation. |
| B5 | Catalog product link. | Original product/supplier price identity and snapshot behavior; inspect existing catalog native dependencies (19 original catalog/supplier operations currently pending) before implementation; do not fake catalog records or expand R8 to all catalog operations. |
| Q1 | Disposable native and browser acceptance. | All applicable original FR-E1–E6 and BOQ integration cases pass; preserve original role behavior, signed CRM context, immutable quote snapshots and native registry regression. |
| Q2 | Release/production acceptance. | Qualified changes merged into public main, applicable CI/replay success, approved exact migration registered once, genuine hosted functional acceptance on authorized session, existing records and 156 identities preserved. Separate pending/deferred evidence and non-Admin hosted limitations. |

## Engineering constraints

Use the existing project_leads schema, signed_context and native repository; never transplant standalone caller-supplied actor headers or trust client role selectors. Retain original permissions and conditional semantics without unrelated restrictions. Use bounded, explicit read projections, server-authoritative transactions, revision checks and fixed-point arithmetic matching original source; do not use browser floating-point money calculations. Existing CRM session/authentication, Cloudflare and Supabase architecture remain unchanged. Use disposable CI qualification before any separately approved production migration. No local application setup, new infrastructure, model training, gradient descent or fine tuning. Preserve revised R7 deferred production binary-processing implementation; do not reapply 20261209021002 or activate its deferred 8641-byte document candidate. Do not invent records or claim unavailable features. Begin E1 next, then E2–E6; B1–B5 follow their verified dependencies. R8 is open; no contract classification promoted in this reconciliation.
