# CP-CRM-FE-MOD-03A — Fund Tracker React foundation and registry migration

Baseline: e5cfc5d007cd1a5bb4154ea2574252155810829d (public main; shared architecture standard 46c9cfa81f7aa062bd60f8e7d9b00502cb945357). Material Sourcing runtime closure remains separate.

## M1–M2 inventory and boundaries
- Existing route/deep links: apps/FundTracker/fund-tracker-application.js; compatibility entry fund-tracker-application.js.
- Signed client: fund-tracker-native.js delegates existing FRT financial snapshot, search, recipients, request creation, filing, date/payee/person changes, approval/release/liquidation, bank evidence, vouchers, accounting, archive, audit, comments, intercompany and company profile. No new API, RPC or state store.
- Safe register: frt-finance-readonly.js. Active company metrics remain company-specific; unified register retains originating company, retrieval-limit warning, safe fields, signed server ordering and 25-row local pagination. A failed unified register never substitutes local company rows. Cross-company detail selection remains delegated.
- Tracker, executive dashboard, OPEX, manual, signed detail and dialogs remain existing presentation/controller contracts. Disconnected bulk import, domain export, repeat/edit/delete remain disconnected. No changes to amounts, dropdowns, recipient/bank data, roles, authentication or financial policy.
- All delegated actions and form names must remain unchanged. Search is signed backend search; local filters operate on loaded projection. Do not invent sorting if not currently offered; preserve canonical order.

## M3 structured registry model
Extract the existing status classification, inclusive date/filing filtering, status options, pagination and company/register projection into a pure module consumed by the legacy renderer. Preserve signed ordering and markup. Dedicated tests cover normal, cross-company, unavailable, filter and paging states.

## Remaining gates
M4–M7: shared route-local React host, dashboard and table components, controller-owned filters and navigation. M8: cross-company parity. M9: delegated workflow and native fallback acceptance. M10: responsive/a11y/performance fixtures. M11: existing CI, merge and exact Worker delivery. M12: signed operational acceptance. No production certification claimed by foundation alone.
