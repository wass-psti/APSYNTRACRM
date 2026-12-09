# CP-INTRACOM-NATIVE-01B — Durable Command Receipt Recovery

**Status:** CP-INTRACOM-NATIVE-01B is merged into public main. Durable receipt lookup is installed in production under migration `20261209000000`; source compatibility and final Preview integration are tracked by CP-INTRACOM-NATIVE-01B.4.
**Base:** `dfae3282d460548b0c53f39579ac618c1fc27aa3`
**Production native activation:** The existing `INTRACOM_NATIVE_ENABLED=true` state remains unchanged. Receipt migration `20261209000000` is registered exactly once; CP-INTRACOM-NATIVE-01B.4 does not apply or replay it.

## Objective

Recover a command whose database transaction committed but whose HTTP response did not reach the browser, including after a full page reload or browser closure. Reuse the existing command receipt table and signed session boundary. Do not store discussion content in browser storage or alter existing roles, grants, department membership, moderation, reporting, or CRM authentication.

## Implementation

1. Add `intracom_receipt_v1`, a signed lookup for the current actor's own command receipt.
2. Acquire the exact advisory transaction lock used by `intracom.signed_submit` before checking the receipt. This makes the result wait for an in-flight submit to commit or roll back.
3. Return only the original command acknowledgement. Recheck the current Work Management session and current thread visibility.
4. Add `createCommandRecoveryStore`. Persist only the opaque request UUID under a workspace-and-user-scoped browser key. Never persist the command envelope or discussion content.
5. On native portal initialization, reconcile pending request IDs. Reopen a committed discussion, or clear a missing receipt so the user can safely re-enter a command that did not commit. If the receipt endpoint is not yet installed or temporarily unavailable, retain the opaque ID, keep reads/navigation available, and block new mutations until the previous outcome can be confirmed.
6. Preserve mounted-session exact-envelope retry and existing command idempotency behavior.

## Milestones and measurable acceptance

| Milestone | Deliverable                          | Acceptance                                                                                                                                                                                                                                                     |
| --------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1        | Signed receipt RPC                   | Same advisory lock as submit; own-actor scope; current session and thread visibility; anon and direct table access denied                                                                                                                                      |
| M2        | Repository adapter                   | Validates contract, workspace, request ID, thread ID and acknowledgement                                                                                                                                                                                       |
| M3        | Opaque browser recovery store        | Stores only request UUIDs; workspace/user scoped; storage errors degrade safely                                                                                                                                                                                |
| M4        | Native portal recovery               | Same-session Refresh and full reload recover committed commands; missing receipt is safe to re-enter; unresolved receipt preserves navigation but blocks new mutations; authentication/visibility errors retain the pending ID until definitive reconciliation |
| M5        | SQL acceptance                       | Found/missing receipt, actor isolation, revoked session, revoked HR visibility, RPC grants, and receipt lookup waiting on the submit lock                                                                                                                      |
| M6        | GoTrue/Chromium acceptance           | Two independent signed users; simulated response loss after commit; page reload recovers the same request; exactly one thread                                                                                                                                  |
| M7        | Regression and responsive acceptance | Existing native lifecycle, desktop/tablet/mobile, light/dark, no browser errors                                                                                                                                                                                |
| M8        | Release certification                | Migration replay, manifest parity, public-main merge, Cloudflare deployment and exact hosted asset fingerprints                                                                                                                                                |

## Invariants

- Existing six RPC contracts and command receipt schema remain unchanged.
- New receipt lookup returns no command request body or discussion content.
- No new roles, department grants, group grants, moderators, HR/IT access, reporting permissions, or workspace memberships are created.
- No change to the existing `INTRACOM_NATIVE_ENABLED=true` state established by CP-INTRACOM-NATIVE-01A.1.
- No synthetic fallback is introduced in native mode.
- An unresolved receipt never permits a new mutation with a different request ID; ordinary reads and navigation remain available.
- Only a successful `found: false` receipt response clears an unresolved ID. Authentication, visibility and transport errors retain it for a later retry.
- No gradient descent, model training, fine-tuning, or parameter-update process is introduced.

## Verification evidence## Verification evidence

CP-INTRACOM-NATIVE-01B was merged into public main through PR #1244. CP-INTRACOM-NATIVE-01B.4 then passed its disposable persistence and responsive workflows on candidate `18c4499c6ec5450a3afdeb0c31fa313c2437a81b`: workflow `48229335169` verified two authenticated GoTrue sessions and PostgreSQL persistence, while workflow `48229333167` passed the frontend, manifest, and four-viewport responsive suite. Explicit evidence markers include `INTRACOM_M5_AUTHENTICATED_CREATE_READ_UPDATE_PASS`, `INTRACOM_M6_ALL_11_LIFECYCLE_ACTIONS_PASS`, `INTRACOM_M9_RELOAD_AND_TWO_SESSION_PERSISTENCE_PASS`, `INTRACOM_M10_IDEMPOTENCY_AND_CROSS_SESSION_CONCURRENCY_PASS`, and `INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS`.

The production receipt migration `20261209000000` and client detail projection `20261209021002` are each registered once; their stored SQL byte lengths and SHA-256 digests exactly match the committed source manifest. The production ledger now contains 432 migrations. A separate mainline-applied Project Leads migration `20261209051711` was restored into the versioned source inventory using its exact 14,141-byte, SHA-256-matched SQL. Production read-only checks found zero discussion threads, replies, or command receipts, 35 ordinary department grants, and zero group grants. No production test records were created. The existing `INTRACOM_NATIVE_ENABLED=true` state remains unchanged.

The candidate has been reconciled with mainline commit `7985e5b1111faf7f4b7e13cc07a7f770ebf75c95`. Current-mainline GoTrue/PostgreSQL persistence requalification passed in workflow `48234771632`. Migration-inventory and frontend validation passed in workflow `48235768470`, including 222 baseline and 216 forward migration checksums, three applied-only archives, three compatibility pairs, and 438 unique versions. M4 remains pending because Supabase Preview is disabled; M7 remains open because six unrelated migrations are still pending in the production ledger.
