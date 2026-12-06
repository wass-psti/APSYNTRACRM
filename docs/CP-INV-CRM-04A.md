# CP-INV-CRM-04A — Purchasing integration

## Verified architecture at main 259e3c0408440224f098ce4aa36551bf19ad0d39

- Material Sourcing migration 20261128151659 retains immutable RFQ revisions, selected quotation revisions, supplier PO links, and distinct client PO links. Its existing helper validates signed source-board access and exact supplier name.
- Supplier PO Procurement is the commercial supplier PO board. Read-only production metadata confirms Approval Status uses the value "✅ Approved". Linked fulfillment uses that existing approval, never creates or mutates the source board. A linked header is a receiving projection, not a second commercial PO. No source identity is exposed through the Inventory read projection.
- Order Intake foundation 20261019112718 and operational registry represent client POs (909 legacy, 2 native at inspection); not stock authorization. Fund Tracker accounting and restricted detail contracts remain independent of stock. Optional RFQ/client PO/fund references and native signed selection remain pending.
- Live ledger has 405 versions, latest 20261206095414; active Inventory items zero after 03A cleanup. No production changes.
- Native independent replenishment orders use existing supplier, item, company, location and unit identities. Order confirmation is a receiving lifecycle state, not a new role hierarchy. Linked source confirmation requires existing approved supplier PO. Do not infer quantities/prices from unstructured board fields: explicit line mapping and review required.

## First candidate

Four private tables (headers, lines, receipts, receipt lines); existing signed workspace guard; existing command claims and stock change kernel. Draft create/edit, submit, confirm, cancel before receiving, atomic multi-line receipts; version checks, delivery reference uniqueness, exact decimal prices and quantities, open-obligation archival/unit guard. No financial valuation or payment changes. SQL deliberately unregistered. Disposable test covers two locations, partial/full receipts, stale duplicate delivery, rollback on invalid second line and conservation. Source-linked positive acceptance, quote/client/fund integration, partial cancellation policy, receipt history projection, concurrent receipt tests, frontend adapter and controls, metrics, and full release certification remain pending. Preserve all 03A checks. No production acceptance fixtures or activation authorized for 04A.

## Native adapter and presentation corrections
Add signed purchase list and command adapter, exact decimal/version/scope validation; new read and mutation RPC classifications. Add bounded historical item label read (including archived items), dashboard label resolution and archived document label lookup while keeping creation choices active-only. Distinguish exact insufficient-stock errors from stale version conflicts; correct valuation placeholder. These changes require runtime/browser certification. A source-linked draft edit preserves the stored source ID if omitted, rather than exposing private external identities through Inventory. No UI purchase form yet.

## First purchasing interface
Add signed purchase register, multi-line draft create/edit, submit/confirm/cancel, partial/full multi-line receipt forms, exact quantity/price fields and retry of original command after uncertain delivery. Optional supplier PO UUID uses existing validation; a signed source picker and full reference integration remain pending. UI does not synthesize records on missing backend. Receipt history details, purchase KPI metrics and browser acceptance are outstanding.

## Supplier selection, receipt history and purchasing metrics
Signed source picker is scoped to existing supplier-board view access and exact supplier name, shows existing approval and linked state, and never reads customer PO as supplier authority. Native source picker replaces manual UUID entry. Separate bounded receipt-history and company-filtered purchasing metrics RPCs, UI register history and dashboard counts; no aggregation of incompatible quantity units. Linked-source positive acceptance and browser fixture extension are still required.

## Extended acceptance
Packaged browser fixture now exercises unavailable purchasing, source selection, draft edit, confirmation, partial receipts, lost-receipt retry, final delivery history, stock projection, metrics and historical archived labels. SQL source fixture uses the exact existing board authority in a rolled-back disposable transaction, confirms unapproved denial, approved transition, duplicate link rejection and removal of source visibility when source access is absent. These additions require terminal verification.

## Concurrency and additive catalog gate
Capture exact post-purchase catalog and candidate checksum, assert every one of the 6555 certified 03A identities remains unchanged and only six new public signed RPCs plus private Inventory objects are added. Add two independent signed concurrent receipt attempts for one remaining quantity/version: exactly one wins, one PT409; replay winning command in both sessions with no extra movement or receipt. Source IDs are validated by existing supplier board contract at link/confirmation rather than adding a foreign key that could obstruct the source module's own deletion lifecycle. This is still an unregistered candidate. Terminal evidence required.
