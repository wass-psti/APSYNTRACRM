# CP-MS-CRM-11A.2 — Mainline Reconciliation and Role-Aware Runtime Acceptance

## Objective

Reconcile the approved CP-MS-CRM-11A.1 feature projection against the current `main` revision without carrying stale unrelated branch history into the production release.

## Implementation

- Load the authoritative MRH domain role and capability list from the existing signed `material_request_hub_bootstrap` RPC during native entry.
- Keep the domain role separate from the effective module-entry role and board VIEW/EDIT state.
- Project existing capabilities into presentation flags only; do not add roles, grants, memberships, policies, RPCs or schema migrations.
- Keep material creation and bulk import under the existing ADMIN plus board EDIT contract; preserve batch edit/archive/restore for any existing board editor.
- Keep archive/restore and batch operations under the existing board EDIT contract.
- Preserve full-board VIEW/EDIT users who have no separate MRH domain-role membership: the optional role lookup must not block their existing board route or board-authorized actions.
- Keep commercial, RFQ/procurement and supplier-reference presentation tied to existing board VIEW eligibility.
- Keep Add Material discoverable for MRH viewers while showing the existing read-only explanation when the creation contract is not satisfied.
- Preserve existing application operation handlers and signed server contracts.
- Restore the RFQ/procurement row action in the automatic full-board presentation.
- Update the existing CP-MS-CRM-03 browser expectation to validate the restored procurement action instead of treating it as a removed manual control.

## Validation

- Five-role disposable projection fixtures: ADMIN, REQUESTOR, APPROVER, WAREHOUSE and VIEWER.
- Signed native-entry tests for role bootstrap, role stability across pages, ordinary entry, and full-board entry.
- Independent commercial/procurement action rendering tests, including automatic full-board mode.
- Existing browser acceptance for full-board Material Sourcing presentation.
- Focused Material Sourcing regression suite, full frontend regression suite and production build.
- Production hosted asset fingerprints and actual authenticated session acceptance after merge.

## Production data and scope

No production membership, role assignment, board membership, role configuration, RLS policy, database migration, pricing version, FX snapshot, procurement record or material record is modified. The change is a frontend capability projection using existing signed context.

No gradient descent, backpropagation, training, fine-tuning, model-parameter updates or training dependency is introduced. The inference-only architecture remains unchanged.
