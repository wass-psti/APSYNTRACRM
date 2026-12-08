# CP-INTRACOM-NATIVE-01B — Durable Command Receipt Recovery

**Status:** Mainline candidate; disposable PostgreSQL and GoTrue/Chromium acceptance passed on source candidate workflow #47982158849. Current-main revalidation is required before merge.  
**Base:** `d8f8c3ef8e022727ad3e8c29c4b4d4ba2afbb48d`  
**Production native activation:** Remains disabled — `INTRACOM_NATIVE_ENABLED=false`

## Objective

Recover a command whose database transaction committed but whose HTTP response did not reach the browser, including after a full page reload or browser closure. Reuse the existing command receipt table and signed session boundary. Do not store discussion content in browser storage or alter existing roles, grants, department membership, moderation, reporting, or CRM authentication.

## Implementation

1. Add `intracom_receipt_v1`, a signed lookup for the current actor's own command receipt.
2. Acquire the exact advisory transaction lock used by `intracom.signed_submit` before checking the receipt. This makes the result wait for an in-flight submit to commit or roll back.
3. Return only the original command acknowledgement. Recheck the current Work Management session and current thread visibility.
4. Add `createCommandRecoveryStore`. Persist only the opaque request UUID under a workspace-and-user-scoped browser key. Never persist the command envelope or discussion content.
5. On native portal initialization, reconcile pending request IDs. Reopen a committed discussion, or clear a missing receipt so the user can safely re-enter a command that did not commit.
6. Preserve mounted-session exact-envelope retry and existing command idempotency behavior.

## Milestones and measurable acceptance

| Milestone | Deliverable | Acceptance |
|---|---|---|
| M1 | Signed receipt RPC | Same advisory lock as submit; own-actor scope; current session and thread visibility; anon and direct table access denied |
| M2 | Repository adapter | Validates contract, workspace, request ID, thread ID and acknowledgement |
| M3 | Opaque browser recovery store | Stores only request UUIDs; workspace/user scoped; storage errors degrade safely |
| M4 | Native portal recovery | Reload and browser-closure recovery; committed command opens the original thread; missing receipt is safe to re-enter |
| M5 | SQL acceptance | Found/missing receipt, actor isolation, revoked session, revoked HR visibility and RPC execute grants |
| M6 | GoTrue/Chromium acceptance | Two independent signed users; simulated response loss after commit; page reload recovers the same request; exactly one thread |
| M7 | Regression and responsive acceptance | Existing native lifecycle, desktop/tablet/mobile, light/dark, no browser errors |
| M8 | Release certification | Migration replay, manifest parity, public-main merge, Cloudflare deployment and exact hosted asset fingerprints |

## Invariants

- Existing six RPC contracts and command receipt schema remain unchanged.
- New receipt lookup returns no command request body or discussion content.
- No new roles, department grants, group grants, moderators, HR/IT access, reporting permissions, or workspace memberships are created.
- No change to `INTRACOM_NATIVE_ENABLED`.
- No synthetic fallback is introduced in native mode.
- No gradient descent, model training, fine-tuning, or parameter-update process is introduced.

## Verification evidence

Source candidate workflow `47982158849` passed both disposable PostgreSQL and real GoTrue/Chromium jobs, including the full-page-reload recovery scenario, two independent signed users, one-thread idempotency, four viewport sizes, and light/dark themes. The current-main integration must pass the same checks before merge. The additive `20261208050000` migration is not applied to production; production still exposes the original six signed RPC wrappers. `INTRACOM_NATIVE_ENABLED=false` remains unchanged.
