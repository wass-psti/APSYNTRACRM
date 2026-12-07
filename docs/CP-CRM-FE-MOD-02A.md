# CP-CRM-FE-MOD-02A — Native Material Sourcing registry migration

Baseline: `46c9cfa81f7aa062bd60f8e7d9b00502cb945357` (public main; [01G standard](CP-CRM-FE-MOD-01G.md)). Retain certified production revision `cea319c1c959ddd2bad1e6f9b0d2ad2b71fa36e7`. This first candidate extracts the presentation model only. React mounting and production delivery remain outstanding.

## M1 — Registry functional inventory

The native route uses [native entry](../frontend/apps/MaterialSourcing/native-entry.js), [native screen](../frontend/apps/MaterialSourcing/native-screen.js), [registry model](../frontend/apps/MaterialSourcing/registry-model.js), [tracker projection](../frontend/material-sourcing-tracker.js), and [reconciliation](../frontend/apps/MaterialSourcing/reconcile.js). Separate integrations/material-sourcing code is excluded.

Existing modes: 9 ordinary identity/public columns; 24 legacy native columns; 25 automatic operational columns. Operational columns include selling VAT-ex/unit, creator account name, vendor/account/supplier PO, quantity, buying currency/value, PHP equivalents, current Key Metrics FOREX references (stored pricing snapshots are distinct), shipping/unit and currency, landed values, VAT-in total, lead weeks and required date. Preserve UUID, zero values, missing/unsupported/unavailable labels and archive/other-group reconciliation.

Summary: total/loaded count, buying, Local, Import, USD/EUR, source distribution by count; nonautomatic totals and warnings. Preserve filters (120-character search, source All/Local/Import/Unknown, overdue), identity/public sorting, original group, partial board notices, nine-column public CSV, creator label fallback, refresh, Add Material, My Requests, Request/Release Queue, procurement, supplier references, import, batch, archive/restore, and details. Existing native screen owns all write workflows.

## M2 — Signed contract and ownership map

- Entry: mrh_native_ordinary_page with existing pagination and scope checks, material_request_hub_bootstrap, existing full-board signed read and second ordinary receipt for board-authorized mode. Ordinary-only never calls generic board/commercial readers.
- Feature projection: ADMIN, REQUESTOR, APPROVER, WAREHOUSE, VIEWER plus independent board VIEW/EDIT and existing board-only context. Retain [feature projection](../frontend/apps/MaterialSourcing/feature-capabilities.js) unchanged.
- Read hydration: loadOperationalCommercial uses three bounded workers, existing per-item protected read, material_request_hub_directory only when names unresolved. loadOperationalBoardPricing supplies saved calculations and FOREX references. Preserve generation/identity checks, no new RPC or persistent cache.
- Existing DOM contract: data-ms-item, data-ms-col, data-ms-sort, data-ms-auto-commercial, data-ms-commercial, data-ms-derived, data-ms-reference-rate, data-ms-requestor-id, data-ms-row-status, data-ms-pricing-state, data-ms-financial-value, data-ms-fx-summary. Existing action names: board-item-detail, refresh-board, mrh-native-source/sort/commercial/procurement/procurement-references/import/batch/archive/restore/pricing, mrh-add-view, mrh-show-items, mrh-export-csv; filter input IDs mrh-tracker-search/source/overdue. Request lifecycle panels and supplier/procurement panels remain native-owned.
- Existing app.js rerenders the whole tracker on filter changes, then mounts operational reads; sorting physically reorders table rows. React migration must not allow two owners to update the same DOM or trigger duplicate reads. Preserve native fallback, existing mutation handlers and stale request protections.

## M3 — Extracted model

projectMaterialRegistry reuses reconcileBoard, materialTrackerRows and filterMaterialTrackerRows; carries existing feature decisions, row identities, column catalog, counts, archive and creator presentation, and public-cell metadata. It does not fetch, calculate prices, add permission logic or replace the signed controller. Native screen consumes the model without changing its markup contract.

Candidate tests cover filters and CSV, numeric zero, 15 role/board combinations, creator identity, archive/partial/wrong scope, and excluded commercial values. Existing source tests and CI must pass before certification.

## M4–M12 — Outstanding

Use a dedicated React host and shared runtime. First reconcile the legacy DOM hydration/sorting boundary: controller-owned placeholder leaves, controlled sorting or an explicitly isolated native subtree, one root and deterministic disposal before native replacement. Mount only on current signed identity/workspace; preserve native fallback and existing read sequencing. Do not remove signed checks. Verify existing action interoperability without writes, all five role presentations, responsive matrix, accessible keyboard flow, comparable performance, full required CI, public main merge, exact hosted package and genuine signed acceptance. No source changes to independent integration, auth, database or role contracts. Do not certify these gates from model tests alone.
