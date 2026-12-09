# CP-INTRACOM-NATIVE-01B — Durable Command Receipt Recovery

**Status:** Current-main candidate; the unresolved-receipt mutation guard is included in the final qualification. The existing native portal remains enabled by CP-INTRACOM-NATIVE-01A.1.
**Base:** `dfae3282d460548b0c53f39579ac618c1fc27aa3`
**Production native activation:** Existing state preserved — `INTRACOM_NATIVE_ENABLED=true`; the new receipt RPC migration remains unapplied.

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

| Milestone | Deliverable                          | Acceptance                                                                                                                                                                                                                                                                      |
| --------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1        | Signed receipt RPC                   | Same advisory lock as submit; own-actor scope; current session and thread visibility; anon and direct table access denied                                                                                                                                                       |
| M2        | Repository adapter                   | Validates contract, workspace, request ID, thread ID and acknowledgement                                                                                                                                                                                                        |
| M3        | Opaque browser recovery store        | Stores only request UUIDs; workspace/user scoped; storage errors degrade safely                                                                                                                                                                                                 |
| M4        | Native portal recovery               | Reload and browser-closure recovery; committed command opens the original thread; missing receipt is safe to re-enter; unresolved receipt preserves navigation but blocks new mutations; authentication/visibility errors retain the pending ID until definitive reconciliation |
| M5        | SQL acceptance                       | Found/missing receipt, actor isolation, revoked session, revoked HR visibility, RPC grants, and receipt lookup waiting on the submit lock                                                                                                                                       |
| M6        | GoTrue/Chromium acceptance           | Two independent signed users; simulated response loss after commit; page reload recovers the same request; exactly one thread                                                                                                                                                   |
| M7        | Regression and responsive acceptance | Existing native lifecycle, desktop/tablet/mobile, light/dark, no browser errors                                                                                                                                                                                                 |
| M8        | Release certification                | Migration replay, manifest parity, public-main merge, Cloudflare deployment and exact hosted asset fingerprints                                                                                                                                                                 |

## Invariants

- Existing six RPC contracts and command receipt schema remain unchanged.
- New receipt lookup returns no command request body or discussion content.
- No new roles, department grants, group grants, moderators, HR/IT access, reporting permissions, or workspace memberships are created.
- No change to the existing `INTRACOM_NATIVE_ENABLED=true` state established by CP-INTRACOM-NATIVE-01A.1.
- No synthetic fallback is introduced in native mode.
- An unresolved receipt never permits a new mutation with a different request ID; ordinary reads and navigation remain available.
- Only a successful `found: false` receipt response clears an unresolved ID. Authentication, visibility and transport errors retain it for a later retry.
- No gradient descent, model training, fine-tuning, or parameter-update process is introduced.

## Verification evidence

The disposable PostgreSQL and GoTrue/Chromium run `48208352320` passed the candidate before the final mutation-guard correction; the current-mainline frontend run `48209559742` passed all eight jobs. The final mutation-guard correction requires a fresh dedicated INTRACOM and frontend qualification before merge. Live production inspection confirmed that the receipt RPC is not installed; the additive `20261209000000` migration is not applied. The existing `INTRACOM_NATIVE_ENABLED=true` state from CP-INTRACOM-NATIVE-01A.1 remains unchanged. The portal now degrades safely when the receipt RPC is not yet deployed, retaining opaque request IDs without blocking ordinary navigation.
