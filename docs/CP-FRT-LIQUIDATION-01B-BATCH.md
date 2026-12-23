# CP-FRT-LIQUIDATION-01B — Batch Liquidation

## Purpose

Add a multi-request liquidation workflow to Fund Tracker using the existing single-request signed liquidation contract. This reconstructs the Fund Release reference's checkbox selection and sequential batch submission without importing Monday.com APIs, board IDs, storage keys, or its status vocabulary.

## Scope

- Start from the current company's signed Fund Tracker request register.
- Select one or more requests, then load each selected request's signed liquidation snapshot.
- Include only requests whose existing server snapshot reports `eligible: true`; show ineligible or unavailable selections as excluded.
- Present an independent receipt form for each included request. Preserve each request's saved receipt lines, notes, and request-scoped supporting documents.
- Submit requests sequentially through the existing `frt_submit_liquidation_v2` client contract, with a unique idempotency key per request.
- Verify each result through the existing signed readback before reporting success.
- Continue after request-level conflicts, but stop the queue after signed-session or membership failures.
- Report partial completion per request; do not automatically retry or roll back successful requests.
- If a result is uncertain, refresh and inspect the signed receipt readback before deciding whether to submit again. Never automatically replay a financial write.
- Refresh the current company register after the queue finishes.

## Compatibility and exclusions

- No database migration, new RPC, role, permission, grant, RLS policy, storage bucket, dependency, or financial policy change.
- Existing single-request liquidation remains unchanged.
- Existing server authorization and lifecycle eligibility remain authoritative.
- The Fund Release reference's `Done` label is not copied into APSYNTRA CRM; the signed APSYNTRA snapshot is the eligibility source.
- Each request retains its own receipt records and attachments. Shared batch-level attachment pointers are not introduced because the current storage contract is request-scoped.

## Measurable acceptance criteria

1. One, two, and multiple eligible requests can be selected from the current company's register.
2. Invalid or duplicate request IDs, duplicate submission keys, ineligible snapshots, invalid receipts, and invalid attachments are rejected before the first financial write.
3. Requests submit sequentially and each uses a distinct idempotency key.
4. A request-level 409 is reported without blocking later independent requests.
5. A signed-session or membership 401/403 stops the remaining queue and marks unattempted requests.
6. Every successful request has a matching signed readback. An exact replay, when deliberately required, uses the same idempotency key and unchanged payload; an uncertain result must first be reconciled against a fresh signed read.
7. A partial batch reports each saved, failed, and unattempted request without deleting or reversing successful submissions.
8. Existing single-request liquidation tests and workflows remain unchanged.
9. A stale application context stops later requests without undoing completed submissions. After partial completion, users refresh and reopen the batch. Previously successful requests are excluded; any uncertain request must be inspected in its refreshed receipt form before a deliberate new submission.
10. Full frontend regression, production build, Cloudflare package parity, and hosted authenticated acceptance pass.
