# CP-INV-CRM-03A — transaction engine candidate
This is one partial candidate under the approved CP-INV-CRM-03A, not an additional phase. The SQL is deliberately outside the production migrations directory. Production master-data write/persistence acceptance remains outstanding. No production activation or test records.

## Implemented candidate
- Exact decimal location balances; movement history available through signed read-only API.
- Receipt, issue and adjustment; server-side available-stock and reason validation.
- Workspace-scoped idempotency key, actor/payload comparison, item/balance locking, atomic receipt.
- Separate stock detail v1 contract, movement ID pagination; master-data snapshot v1 unchanged.
- Stocked-item archival and historical unit-change guards.
- Preserve existing signed workspace boundary and private-table access. No new roles/dependencies.
- Exact disposable replay tests with two connections, retries and ledger reconciliation.

## Remaining approved scope
Transfers and requisitions (reservation, dispatch, partial receipts, returns), open-obligation guards, native UI and adapter, full regression, migration registration and exact fingerprint, actual production acceptance. Do not merge or activate on movement tests alone. Procurement and advanced valuation/reporting remain separate. No training processes.

## Lifecycle candidate extension
Movement candidate run 47632016865 passed; artifact 15979759120. Add single-item transfer and requisition documents matching the synthetic UI, explicit destination item/unit matching, approved reservations, dispatch, partial receipt, partial issue and returns, cancellation release, open-obligation guards, version checks and idempotent commands. Header/line multi-item expansion remains pending; do not claim full scope. New document list RPC is paginated. Both SQL candidates remain unregistered. Lifecycle acceptance executes after existing movement concurrency checks. Native UI and production activation remain pending.

## Frontend contract adapter
Add signed movement posting, stock detail, document listing and versioned transfer/requisition command methods, exact decimal validation and receipt scope tests. No production UI toggle yet; actual operational page integration and browser fixture coverage remain pending.

## Lifecycle replay corrective evidence
Run 47633084046 failed with SQLSTATE 42P01, missing FROM-clause entry for inventory_transfer_command_v1, while writing a command receipt. Rename both lifecycle functions' local receipt variables to command_receipt and assign directly, avoiding ambiguous qualification. Exact revision must be recertified. Targeted native adapter and existing master-data tests: 7/7 passed using Node 24.22.3 with exact fetched candidate source; locked CI remains required.

## Transaction-driven metrics and shared API routing
Corrected lifecycle and frontend runs 47633354572 and 47633354584 passed at 4e499e1. Add separate signed metrics RPC with active/in-stock/out-of-stock/low-stock/reserved SKU counts, open documents, and recent movements. Never aggregate incompatible units or infer valuation. Register new reads and mutations in existing DomainApi classification; preserve existing request semantics. Exact disposable replay required. No production activation.

## Native operational UI
Add stock movement forms and per-location balances/history, single-item transfer and requisition forms/lifecycle controls, paginated registers, native dashboard metrics and capability detection. No synthetic fallback. Uncertain writes retain the original command in the mounted signed app; navigation/filter/refresh are disabled while unresolved. Browser transport fixture still needs extension and full verification; multi-item expansion remains pending.

Extend packaged signed-host fixture to cover capability absence, movement submission with lost-receipt recovery using the original command ID, transfer and requisition lifecycle controls, metrics and read/write request classifications. Fixture tests are not production or SQL certification.

## Multi-line document database candidate
Introduce batch headers and line membership over the certified single-item lifecycle kernel. Whole-document transitions are atomic, all participating items lock in deterministic order, partial fulfillment is line-specific, header versions and idempotent command receipts are authoritative. Direct child mutation is disallowed because it would break document integrity. Disposable tests cover two distinct items, rollback when one line cannot reserve, retry, partial receiving/issuance and returns. Batch list is separate; standalone list exclusion, metrics de-duplication and multi-line UI wiring remain to be completed. No production registration or activation.

Batch records now have separate signed paginated reads and header command adapter. Standalone lists exclude grouped child rows; dashboard open-document counts include each batch once. Added disposable assertions for scope and non-duplication. Multi-line page wiring remains outstanding until next commit.

Multi-item creation and grouped register are now connected to the header adapter, with 2–50 lines, common company direction or department/purpose, atomic header actions and line-specific fulfillment. Browser fixture needs explicit batch transport and multi-item interaction coverage; exact certification remains pending.

Correct browser timeout in run 47634237630 by explicitly naming operational select elements, consistent with master-data editors. Add batch fixture list/command transport and two-item creation, whole-header transitions, per-line fulfillment and return browser coverage. SQL batch replay run 47634508764 passed before list/metrics reconciliation extension. Final integrated certification pending.

Add bounded stock overview RPC (up to 100 item IDs), exact aggregate strings per item, company filter and inbound/outbound in-transit values derived from outstanding dispatched transfers. Inventory desktop/mobile records consume this read with no N+1 request pattern. Disposable tests reconcile reservations and partial transfer quantities. Browser fixture verifies displayed balances.

## Batch list/metrics replay corrective evidence
Run 47634713138 failed with SQLSTATE 42601 because two replacement function definitions had single-dollar delimiters after string substitution. Restore exact paired PostgreSQL dollar quotes in both definitions (two opening, two closing). Initial batch SQL certification 47634508764 and packaged frontend including single/multi-item controls 47634869659 passed; latest combined revision still requires replay.

## Exact migration generation and replay
Generate the combined candidate with Supabase CLI 2.121.0 in the existing GitHub-hosted disposable stack, preserve its exact SQL bytes/hash, apply exactly one version after the 404-entry foundation, and capture the full additive catalog digest before fixtures. All movement, single/multi-line, metrics and overview tests run against that exact combined migration. Once a certified source is registered, reuse its exact bytes and version rather than minting a new one. Production activation remains prohibited pending master-data acceptance and explicit release gates.

## Certified migration registration
Workflow 47635254115, tested merge SHA e1881730ae9cebf60d722997aec6eab3ea942bdc, head 92403c840ac1340e26ab0a052fa3a3345a863c5b: terminal SUCCESS, 11/11 steps PASS, 17/17 triggered workflows successful. Artifact 15981835771 ZIP SHA-256 7cecfc11557ff62af217975b692a8fd0cb6a73376ea508042cffab5b81b84198. SQL 20261206095414_cp_inv_crm_03a_transaction_engine.sql, 58367 bytes, SHA-256 d0afc6d08b4e05a9868132ee7f4b11763082c65db8372dc659e58aa9f264b4cd. Expected post-transaction catalog: 6555 identities, SHA-256 e515b54658e697dac71c9590dd22fc9fd35f3b1098220a3ba85ad4cc5c1ff69a; 6376 existing objects preserved, 179 additive identities, nine public RPCs. Register that exact migration and add only its version to the historical replay's explicit repository-only exclusions; retain the actual historical ledger and catalog baseline. Replay must reuse pinned bytes, version and catalog fingerprint. Registration is not production activation. Production master-data write/readback acceptance is still a mandatory prerequisite, and no persistent synthetic production fixtures are authorized. Do not apply blanket migration pushes or merge an unaccepted release.
