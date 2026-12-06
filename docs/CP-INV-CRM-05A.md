# CP-INV-CRM-05A — final Inventory phase

## Read-only baseline, 2026-12-06

Main 0a056d859aa942a5f11f26376788ce357473eaaa, PUBLIC. Production 406 applied versions, 6,651 catalog identities, SHA-256 e983b9c6fff281f159357dbb8eefe265172e7bfde3849aa4c6d790161a53a0ef. Zero active items, zero nonzero balances, 33 preserved prior acceptance movements. No production data changes.

## Gap register

- Existing: minimum quantity, active SKU and low-stock metrics, persisted identifier fields, loaded master-data CSV, current purchasing/transfer/requisition/movement workflows.
- Missing: native report page (placeholder), historical quantity reports, historical cost snapshots, approved cost and FX policy, report XLSX/print, complete import, maximum/reorder settings, barcode/QR generation and lookup/scanning, stocktake and item media/attachments. Do not duplicate existing master data.
- Existing Material Sourcing FOREX board contract supplies PHP per USD/EUR with source identity/date, not all eight supported purchase currencies. Reference unit cost is mutable master data and is not historical acquisition cost.
- Existing stock ledger uses item/location/unit and signed command identity; purchase receipt lines capture actual quantity and order currency/price, but no receipt-time exchange rate. Prior 33 movements are QA-only; retain them, do not infer historical financial amounts.

## First independent candidate

Signed read-only report endpoint using existing workspace guard, nine bounded keyset projections, Philippine calendar dates for activity/movement/as-of quantity. Current order and document line states explicitly labeled; no historical reservation reconstruction or financial valuation claims. No mixed-unit quantity totals. Historical item labels are current, not historic. Transfer reports filter either party, grouped children retain parent identity. Native report center with typed columns, scope/cursor validation, complete paginated CSV export limited to 10,000 rows, spreadsheet formula neutralization. Exports are live multi-page reads, not transactionally frozen snapshots. Specific over-receipt error message. Existing contracts unchanged. SQL unregistered, candidate CI required. XLSX, print, receipt-level report, aging, dashboard charts, policy and operational completeness remain pending.

## Accounting policy recommendation — approval required before valuation activation

Recommend perpetual weighted average at company + item + base unit, location-independent cost pool with per-location physical ledger. Use PHP functional currency per company only after confirmation; purchase currency and original acquisition cost retained, approved immutable PHP-per-currency observation with source and date at receiving, PHP rate 1, no silent substitution or current-rate replay. USD/EUR existing observations subject to effective-date approval; other currencies require verified manual rate or authoritative source. Define recoverable VAT exclusion, directly attributable landed cost allocation, returns at original attributable issue cost, transfer cost carried at dispatch and reconciled on partial receipt, intercompany financial markup excluded from consolidated operational inventory value unless explicitly approved. Unknown opening or historical costs must be marked unvalued, not zero. Preserve exact decimal stock quantities, proposed cost scale and residual rounding policy to be confirmed with accounting. No automatic GL or payments. IAS 2 alignment requires lower-of-cost-and-NRV policy and accounting review before claims of financial reporting compliance. No training or model optimization.

## Acceptance

M1 initial source/production gap findings documented; remaining actual scanner/media/stocktake behavior verification and original requirements traceability required. M7 first operational report candidate; SQL and frontend regressions pending. No other milestone claimed complete solely by code changes. No production migration or QA data authorized for this phase yet.

## Report traceability extension
Add individual delivery receipt line history and explicit transfer/requisition UOM labels (current source item unit; historical movement unit remains pinned in the ledger). Correct exact duplicate delivery unique-index error in addition to over-receipt. Extend packaged browser fixture to prove unavailable-service behavior, report selection, bounded pagination and full CSV download. Await terminal regression.

## Operational intelligence candidate
Add independent server-authoritative summary: six complete month slots with event counts, top eight active SKU categories and explicit remainder, and 90-day descriptive issue frequency for active items (0, 1–4, 5+; excludes transfer dispatch). No mixed-unit totals or model training. Dashboard has responsive accessible table and chart; existing stock and purchasing metrics remain intact. Category distribution is counts, not cost. All 6,651 existing identities must remain unchanged. Await terminal regression.

## Physical stock count candidate
Signed absolute physical count with observed balance version and current unit. Audit row persists even for zero variance; nonzero adjustment posts through the existing public movement function using a fresh child command within the same parent transaction. Stale balance or below-reservation count rejects without stock writes. No new approval hierarchy. Native Stock Movements form includes physical count mode and stocktakes report. Disposable SQL acceptance added; packaged browser and concurrency/reservation tests outstanding. No production changes.

Physical count acceptance extends existing fixture with reserved-stock rejection and a corrected snapshot signature (limit before archived flag). Browser tests exact positive adjustment and no-variance count. Adapter unit tests cover zero count, negative and excessive precision, and exact duplicate delivery messaging. Await terminal evidence.

## Replenishment policy candidate
Optional versioned item/company/unit policy for maximum and reorder quantities; existing minimum remains authoritative and unmodified. Explicit disable with null values. Server validates minimum ≤ reorder ≤ maximum; if subsequent item minimum/unit changes, report marks policy needs review rather than blocking existing item workflows or computing invalid suggestions. Projection uses on-hand less reservations plus confirmed purchase incoming and dispatched inbound transfer remainder. No automatic PO creation. Add signed idempotent command and read contract, item detail editor, report columns, disposable validation. Await integrated regression; browser fixture for policy edit is still pending.

Add native browser policy creation, readback and disable, adapter exact response validation, and report optional numeric field validation. Earlier stocktake replay failed solely at incorrect fixture snapshot arity; corrected in 5ea27ce. No schema activation.

## Receipt cost and identifier implementation
- Every newly posted receipt line receives an immutable original purchase-currency unit-price snapshot via an additive trigger/table. Historical receipts without a snapshot remain explicitly `Not captured`; the system does not reconstruct a past cost from mutable order data. Receipt report reads the snapshot, while purchase report continues to show current order-line values. This does not create PHP functional-currency valuation or weighted-average cost.
- Barcode/QR generation: Code 128 preview from SKU and QR payload `APSYNTRA-INV:<company>:<sku>`; user explicitly applies generated values before saving. QR encodes only the internal company/SKU lookup token.
- Scanner: native camera BarcodeDetector for supported QR/linear formats when available; manual/keyboard-wedge input always remains available. Exact signed lookup searches loaded or unloaded items by SKU, barcode or QR, and returns a bounded 10-match page. Camera permission is requested only after explicit Start camera action; stream is stopped on completion/close.
- Dependencies pinned: qrcode.react 4.2.0 (ISC) and jsbarcode 3.12.3 (MIT); JSBarcode dynamically loaded only for label preview. npm audit --omit=dev reported zero vulnerabilities at lock generation.
- Disposable SQL tests prove immutable receipt-price snapshots after current order price mutation, exact identifier lookup, company scoping and blank-input rejection. The original concurrent-receipt fixture predates the snapshot trigger and correctly remains `Not captured`; a separate post-migration receipt fixture proves the trigger captures the original price/currency and the report preserves them after the current order-line price changes. No historical cost is backfilled from mutable data. Packaged browser fixture exercises QR/Code128 generation and keyboard-wedge lookup. Camera hardware and physical mobile acceptance remain separate.

## Receipt report legacy handling correction
Client report validation now permits `Not captured` only in the receipt unit-price field for historical receipt lines that predate the snapshot table. All other numeric receipt columns remain strictly numeric. This prevents falsely rejecting honest legacy records.

## Printable report output and XLSX export
- The native report center prints only the selected report title, company/date scope, notes and visible report table, with print-specific monochrome layout and hidden application controls. Browser acceptance stubs `window.print` and verifies the explicit print action.
- XLSX export now downloads the complete signed, paginated report (maximum 10,000 rows) with title, company/date scope, notes, frozen header, filters, readable column widths and landscape print setup. CSV remains available with formula neutralization.
- XLSX cells are stored as inline strings rather than formulas or floating-point numbers. This prevents formula execution and preserves exact decimal stock quantities beyond spreadsheet floating-point precision. It intentionally does not turn quantities into calculated accounting values.
- Pinned dependency: `fflate` 0.8.3 (MIT), no transitive dependencies; `npm audit --omit=dev` reported zero vulnerabilities after lock generation. Unit tests inspect the ZIP package and worksheet XML; Chromium acceptance checks the downloaded XLSX signature and filename.
- The report is a live multi-page read, not a transactionally frozen snapshot. Actual camera-hardware acceptance, bulk import and item-media/attachment workflows remain outside this report-export increment.
