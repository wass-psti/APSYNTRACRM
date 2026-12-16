# CP-TL-REPEAT-DOCUMENT-01A — Repeat This Document

**Application:** TradeLink  
**Repository:** `wass-psti/APSYNTRACRM`  
**Scope:** All six existing TradeLink document modules  
**Database migration:** None required

## Objective

Allow an existing eligible submitted document to seed a genuinely new, editable TradeLink document. The source record remains unchanged.

## User workflow

1. Open **All Documents**.
2. Open the row's **Actions** menu.
3. Select **Repeat This Document** on an eligible submitted document.
4. TradeLink performs a fresh signed read and checks the source ID, Board item, document number, type, workflow state and revision against the displayed row.
5. TradeLink opens the matching native Create New editor with the source's business content prefilled.
6. The user reviews and edits the new document, then saves through the existing signed create transaction.

The action is not shown for Draft records. Saved For Approval and Revision Required documents are repeatable because they already exist as submitted workflow records. It uses the existing TradeLink create capability and document-read contract.

## Copy contract

Preserve editable business information, including company profile, customer/supplier details, references, terms, currency, applicable tax and discount settings, amounts, delivery/payment conditions, and line-item descriptions, quantities, units and serial identifiers.

For the new document:

- Clear the document number so the existing server-side numbering mechanism assigns a new one.
- Set the document date to the current local date.
- Start with the existing **For Approval** default; the user can explicitly choose Draft.
- Reset a repeated Quotation's commercial status to **Working on it**.
- Generate new line-item IDs.
- Clear reviewer assignments, approval fields, workflow evidence, operational sign-offs, and signature fields.
- Clear the cheque number for Payment AR and supplier PO number for PO to Suppliers.
- Do not copy attachments, immutable revisions, audit events, approval decisions, or source workflow state.

Amounts, commercial terms, due dates, delivery dates and source references remain editable and are prefilled for review. Repeating a Payment AR does not record or confirm a payment. Repeating a Delivery Receipt does not confirm delivery.

## Persistence and integrity

- The click only performs a signed read and prepares transient editor state; it does not create a database record.
- Save uses the existing `TradeLinkDraftWorkspace.save` and native `tl03_document_create` path.
- The server assigns the new document number, document ID, revision 1 and Board item.
- Existing document, revision, audit, approval and attachment histories remain associated with the source only.
- No new tables, RPCs, migration identities, roles, permissions, or parallel storage paths are introduced.
- The feature does not change the existing inference-only application architecture and introduces no model training or optimization processes.

## Measurable acceptance criteria

| ID | Acceptance criterion |
|---|---|
| RPT-01 | All six document types can seed a new draft from an eligible submitted source. |
| RPT-02 | Source identity, revision, Board item, document number, type and state are freshly verified before prefill. |
| RPT-03 | New document number is blank in the editor and is assigned by the existing server create path on save. |
| RPT-04 | All copied line items receive new unique IDs; descriptions, quantities, units, prices and serials are retained. |
| RPT-05 | Reviewer assignments, approval evidence, sign-offs, attachments and source history are not copied. |
| RPT-06 | The original document content, revision, approval, attachment and audit history remain unchanged. |
| RPT-07 | The repeated document is editable before save and uses the existing save/readback/Board reconciliation. |
| RPT-08 | No database migration, new RPC, permission change, or new dependency is introduced. |
| RPT-09 | Unit, repository-rendering, React presentation, full regression, type/check and production build checks pass. |

## CP-TL-REPEAT-DOCUMENT-01A.2 — Runtime binding correction

Authenticated production acceptance exposed a runtime reference error when selecting **Repeat This Document**: `TL03_DOMAIN_WRITES_ENABLED is not defined`. The action renderer already uses the existing domain write flag in its own module, but the click handler in `frontend/app.js` also references that flag. ES module bindings are module-scoped and are not shared automatically.

The correction imports the existing `TL03_DOMAIN_WRITES_ENABLED` export into `frontend/app.js` from the same versioned TradeLink domain client already used by the TradeLink application renderer. The existing feature gate and create workflow remain unchanged.

A regression assertion now verifies that the runtime handler's module explicitly imports the referenced binding. The application entry cache identifier is advanced so production browsers load the corrected `app.js`. The focused branch is included in the existing frontend validation workflow; non-main qualification does not deploy to production.

No database migration, new RPC, permission change, dependency, or model-training/optimization path is introduced.
