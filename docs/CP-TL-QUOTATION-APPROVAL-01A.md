# CP-TL-QUOTATION-APPROVAL-01A — proposed routing contract

Status: non-activated candidate. No signed save/review behavior changes.

## Proposed business matrix

| Currency | Total | Original creator | Required roles |
| --- | --- | --- | --- |
| PHP | Below PHP 1,000,000 | Non-GM | Sales, R&D, iFab heads |
| PHP | Below PHP 1,000,000 | APS | Existing GM exemption |
| PHP | At or above PHP 1,000,000 | Any | Sales, R&D, iFab heads, GM |
| Supported foreign currency | Any | Any | GM only |

The equality boundary, all-listed-approvers interpretation, APS foreign/high-value signed review handling, and exemption scope are proposed business interpretations, not production policy activation. Resolve role identifiers to distinct existing signed identities before activation; verify the R&D designation against the intended account. Existing special account-specific quotation policy must be superseded for new revisions only under the approved matrix. Do not alter non-quotation policies.

## Integration requirements

- Reuse canonical commercial calculation: final total after discount plus applicable VAT. Compute PHP threshold from authoritative persisted values using exact numeric arithmetic and an agreed centavo rounding rule; do not trust client totals. Foreign currency must never depend on FX.
- Bind the required approval assignments and policy version to the immutable document revision and original creator. Do not reclassify using the latest editor.
- Preserve historical evidence and existing pending legacy revisions until an explicit transition policy is approved. Require the new route when a new in-scope revision is submitted.
- Extend the existing review evidence contract to support one, three or four distinct signed approvers, idempotent decisions, rejection and revision invalidation. Preserve existing Use Time Now behavior without fabricating new approval evidence.
- Update signed projections, assignment list, editor, activity, notifications, revision history and PDF evidence consistently. Do not introduce global role/RLS changes.
- Verify the existing save/submit, review, decision, repeated validation and snapshot functions against a disposable database. Require final approval only after all assigned approvals, including independent concurrent decisions.
- Qualify backend and frontend changes together; retain public repository visibility, serialized delivery and mandatory CI. No production migration or live transaction is authorized by this candidate alone.

The resolver is intentionally unused in application runtime; its tests exercise the proposed route only.
