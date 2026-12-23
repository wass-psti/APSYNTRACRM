# CP-PL-PDE-01H-UAT.2C — Source reconciliation and shell candidate

## Authoritative inputs
- User-supplied Master Prompt v1.0, 7 December 2026, 37 pages, sections 9, 10.6 and 13 (original requirements R1–R5, FR and AC identifiers).
- User-supplied Project Leads · Pre-design Engineering.html, original design reference. Do not copy demonstration records, mock role selector, or inline simulation logic into production.
- Certified standalone source `0bddf9e00b3038f471d5ad5f09d8a466973957fb` in wass-psti/Project-Leads-Pre-Design-Engineering.
- Existing native CRM baseline `31ebe80912438113c14b8cd3793f6b3dcd3548d7`.

## Initial source-to-native gap register
| Original screen | Source | Native state / remaining work |
|---|---|---|
| M01 Pipeline | lead-registry.tsx, pipeline/page.tsx | Bounded Kanban read; exact global KPIs, cards and intake missing |
| M02 All leads | lead-registry.tsx | Bounded registry, filters, pagination; intake, saved views, bulk operations, source table fidelity missing |
| M03 Lead overview | leads/[id]/page.tsx | Signed detail, drawer, stage and assignment mutation absent |
| M04/M05 BOQ commercial/ordinary | boq-workspace.tsx | Missing native pricing and BOQ commands; retain original R5 omission of cost fields on server |
| M06 Quote preview | quote-workspace.tsx | Missing quote lifecycle, immutable snapshots, PDF preview |
| M07 Catalog | catalog/page.tsx, product-datasheets.tsx | Missing catalog operations and BOQ application |
| M08 Suppliers | suppliers/page.tsx | Missing supplier operations |
| M09 RFQ | rfqs/page.tsx | Missing comparison and supplier quote application |
| M10 Handover | handover-workspace.tsx | Missing native PO, checklist, conversion contracts |
| M11 Dashboard | app/page.tsx | Missing authoritative aggregates; original standalone dashboard coverage also requires verification |
| M12 Mobile | globals.css, workspace components | Existing bounded-view fixture coverage only; full hosted responsive parity pending |

Other required areas: original client list/detail layout (native persistence already present), engineering, activity, documents, task/timeline, knowledge, notifications, settings and workload. Original standalone shell itself had deferred top-level Quotes, Projects and Dashboards routes; do not claim these are fully implemented merely because the navigation is restored.

## Initial candidate
Adapt original grouped navigation and exact color tokens from the certified AppShell/globals.css. Retain native repository, authenticated host and existing role/access behavior. Incomplete routes are noninteractive and explicitly unavailable; no fake records or business behavior. Barlow and Barlow Semi Condensed declarations are present but pinned licensed self-hosted font assets still need integration. No remote font requests, global CSS resets, fixed viewport sidebar, or second authentication system. Existing Table default preserved until full original pipeline dashboard is integrated. Mobile shell adapts to available application width, not just window width.

R1 initial audit completed for listed surfaces; detailed FR/AC-to-contract trace and mockup comparison remain open. R2/R3 partial candidate, R4–R16 not certified. Add browser assertions for shell navigation, original palette and nonfunctional destination honesty while preserving all existing signed registry and lifecycle assertions. No database migrations, production account changes, external services or model training. No promotion before qualification.

## R1.1/R2.1/R4.1 continuation

- Original 156-operation inventory classified in `docs/project-leads-native-operation-trace.json` against the actual native baseline. Counts: {"adapted-platform":3,"partial":11,"implemented-contract":11,"pending":129,"deferred":2}. Classification is not parity certification. Original two external-delivery deferrals retained; no fabricated endpoints.
- Original pinned Fontsource packages 5.3.1 verified against both SHA-512 integrity values in source pnpm lockfile. Latin WOFF2 weights 400/500/600/700 Barlow, 600/700 Semi Condensed and both OFL notices vendored. No runtime external font request. Non-Latin subset expansion not certified.
- Original registry five KPI formulas restored from lead-registry.tsx. Counts explicitly represent only the current bounded page (the same semantics as original source); whole-workspace KPI and dashboard aggregate endpoints remain missing. Loading and errors display em dash, not misleading zero. Original type chip, client label, assignee initials and stuck treatment on cards. Existing source view and signed filters retained. Cards are not yet clickable detail links because native signed detail contract is absent.
- R5.1/R6.1 lead intake/detail mutations require original domain-service port and disposable SQL qualification before separate production activation; not simulated in this change.
