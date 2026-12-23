# CP-CRM-GLOBAL-SEARCH-03A.4 — Auxiliary Native Search Integration

## Objective

Connect the five previously qualified auxiliary native-search adapters to the live APSYNTRA CRM global-search registry and make each selected result open its exact read-only record detail.

## Scope

- WorkTracer Portal — Daily Department Activity
- Project Leads PDE — lead registry
- WASS/PSTI Inventory — item records
- Paseo de Lomboy — reservations
- Chatroom — conversations

The implementation reuses the existing source adapters, signed read contracts, and existing detail readers. Auxiliary adapters are evaluated only while the active workspace is Work Management, matching the existing application route surface. Their record details open through the existing read-only native detail drawer.

## Registry capacity

The current registry limit remains 20 adapters. The composition is six existing shell adapters, nine existing native-app adapters, and five auxiliary adapters. No capacity expansion or result truncation is introduced.

IntraCom is already a native application, but its global-search adapter is deferred to CP-CRM-GLOBAL-SEARCH-03A.5. It would be the 21st adapter. That follow-up must measure the current 20-adapter query latency and request fan-out before changing the limit. It must use the existing signed IntraCom list/detail contracts and must not mark threads read during search or detail inspection.

## Acceptance criteria

1. All five auxiliary adapters are present in the live registry; total registry size is exactly 20.
2. Each auxiliary search source returns no records outside Work Management and makes no source RPC in that workspace.
3. Selecting each source result opens its exact record detail after the corresponding native route is mounted.
4. Existing native detail readers and source contracts are reused; no writes or read-state mutations are introduced.
5. Project Leads registry/detail RPCs use the existing BOARD_READ_RPC retry/coalescing path.
6. Existing 15 adapters, result bounds, search ranking, workspace switching, and notification behavior remain unchanged.
7. The focused auxiliary contract workflow, full frontend validation, and hosted Worker verification pass.

## Delivery constraints

- No database migration or new backend RPC.
- No new dependency or local setup.
- Public repository and serialized Cloudflare release policy preserved.
- Inference-only architecture preserved; no training, gradient descent, or model-parameter updates.
