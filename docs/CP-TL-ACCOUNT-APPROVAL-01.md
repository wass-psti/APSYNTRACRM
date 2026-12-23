# CP-TL-ACCOUNT-APPROVAL-01 — Dsenagan Single Management Approval

## Scope

Apply a dedicated, revision-bound approval policy to TradeLink quotations created by `dsenagan@watchdogautomation.com.ph`.

Policy identifier: `dsenagan-management-single-v1`.

Required approver: `asenagan@watchdogautomation.com.ph`.

The Sales Supervisor account `aacsenagan@watchdogautomation.com.ph` is not assigned and is not required.

## Behavior

- A dsenagan quotation saved as Draft remains Draft.
- A dsenagan quotation saved For Approval remains pending until asenagan records the existing secondary review stage.
- The primary reviewer assignment is empty. No synthetic primary event is created.
- The secondary assignment is fixed to asenagan by both the editor and the save RPC.
- One genuine, revision-matched secondary event transitions the quotation to Approved.
- Duplicate secondary submissions remain idempotent.
- The policy is limited to the existing TradeLink board and Quotation document type.
- Supplier PO, the other TradeLink document types, other creators, the GM exemption, and the approval-free creator policy retain their existing behavior.

## Implementation

- `frontend/tradelink/approval-policy.js`: registers the new policy and its single required stage.
- `frontend/tradelink-draft-workspace.js`: renders the single Management assignment and canonicalizes the submitted draft.
- `frontend/tradelink-domain-client.js`: recognizes and validates the new policy's signed review response.
- `frontend/app.js`: verifies the persisted policy and reviewer assignment after save.
- `frontend/tradelink/quotation-print.js` and `frontend/tradelink-saved-document-output.js`: show the Supervisor stage as not required and identify asenagan as the approver.
- `supabase/migrations/20261202110000_cp_tl_account_approval_01.sql`: extends the existing immutable revision policy, capture trigger, evidence evaluator and review RPC while carrying forward the production `20261126072856` universal shared-save implementation (including user Board-item creation and `revise-approved`). It preserves historical exemption rows and checks their digest before commit.
- `sql/tests/cp-tl-account-approval-01-disposable.sql`: verifies the dedicated policy, exact assignment, rejection of the excluded account, one real Management approval, idempotency, and unchanged PO/other-creator behavior.

## Validation

Run:

```sh
npm test
npm run check
npm run build
node scripts/verify-migration-source-manifest.mjs
bash scripts/cp-tl-gm-05a-disposable.sh
```

The disposable PostgreSQL suite uses synthetic identities and rolls back the new account-specific test record. It does not modify production accounts or commercial documents.

## Production activation

The migration is a registered forward migration and is intentionally not applied by GitHub Actions. Production activation remains a separate controlled database deployment step. Hosted account acceptance must confirm one genuine asenagan approval and the absence of any aacsenagan review event before the initiative is certified.
