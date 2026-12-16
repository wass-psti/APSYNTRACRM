# CP-PLATFORM-RENDER-STABILITY-01A.6 — Scope-Aware Cache Invalidation and Bounded Context Recovery

## Objective
Prevent unrelated Fund Tracker, Material Sourcing, Order Intake, and board-domain operations from cancelling an in-flight signed workspace-context read, while preserving authoritative rejection when the signed actor, session, or workspace changes.

## Verified current-source findings
- frt_request_assignment is a PostgreSQL STABLE read, but it was listed in BOARD_MUTATION_RPC. Its successful read therefore ran the mutation commit invalidation path.
- FRT STABLE reads frt_assignable_people, frt_liquidation_snapshot, and frt_list_saved_recipients were not classified as reads. They took the conservative unknown-RPC path and invalidated signed context before execution.
- The signed company-profile writer frt_update_company_profile_v2 was not classified as a domain mutation.
- Material Sourcing had unclassified STABLE reads for task, pricing, procurement, FX, and quote projections. It also had unclassified writes for atomic material/pricing edits, FX capture, and procurement revisions.
- mrh_material_create_receipt is a VOLATILE receipt lookup because it takes a transaction advisory lock. It is not eligible for read coalescing/retry, but it does not need to invalidate signed context.
- Board mutation RPCs without p_board_id cleared every board snapshot by calling the default full invalidation, which also advanced the unrelated signed-context generation.
- The current Material Sourcing item-scoped invalidations and refreshWorkspace same-scope path already preserve context; those corrections remain unchanged.
- frt_sec14_auto_foreign_denials has no applied SQL declaration in the repository snapshot and is intentionally left on the conservative unknown-operation path until its deployed contract can be verified.

## Implementation
1. Add verified PostgreSQL STABLE FRT and Material Sourcing projections to BOARD_READ_RPC; move frt_request_assignment out of the mutation set.
2. Classify FRT company-profile and Material Sourcing FX/procurement writers as non-board domain mutations.
3. Classify Material Sourcing atomic item/pricing writers as board mutations. Their successful commit invalidates board snapshots and publishes the existing board hint, but does not invalidate signed context when no board ID is supplied.
4. Keep the VOLATILE material receipt lookup non-board and non-retryable.
5. Make platform board refresh and ordinary stale-view teardown context-neutral. Explicitly invalidate context only for confirmed session/actor changes or confirmed workspace transitions; temporary context failures do not advance the context generation.
6. Permit exactly one fresh signed-context read after an uncategorized-operation invalidation once the unknown operation settles, or after an explicit cache reset when the caller supplies a valid expected workspace (or explicitly opts into initial recovery). The original and fresh responses must confirm the same workspace and signed session. No mutation is retried.
7. Preserve conservative invalidation for truly unknown RPCs and terminal handling for session/actor changes, workspace changes, denials, and a second generation change.
8. Treat an explicit cache reset as recoverable only when the caller supplies the expected workspace (or explicitly opts into initial recovery). Treat workspace-transition and session-reset invalidations as terminal even when a stale response happens to contain the old workspace.
9. Keep the browser fixture honest: same-scope reset uses explicit-reset; a real workspace transition changes the fixture's authoritative workspace before the pending read completes.

## Acceptance criteria
- All newly classified STABLE reads use requestKind: read, remain retryable only under the existing bounded read policy, and do not advance contextReadGeneration.
- The volatile receipt lookup remains non-retryable and does not invalidate context.
- Known board writes invalidate board snapshots only after a successful receipt; known non-board writes do not flush board snapshots.
- Board writes without p_board_id never invalidate signed context.
- A normal signed context request racing an unknown RPC, or an explicit reset with a valid expected workspace, can recover with at most two context reads. Unknown operations must settle first; original and fresh responses must confirm the same workspace and unchanged actor/token.
- A different workspace, changed actor/token, sign-out, actual workspace transition, server denial, or repeated invalidation is not accepted or retried beyond the single read recovery.
- An explicit same-scope reset completes with exactly two context reads total; a fresh response for a different workspace is rejected.
- The real two-tab Chromium fixture separately verifies explicit-reset recovery, actual workspace change, actor change, token change, and sign-out; all transition cases terminate after one read.
- Platform board refresh and ordinary stale-view teardown remain context-neutral; confirmed session/actor changes and workspace transitions explicitly invalidate context.
- Existing Order Intake contracts and all Fund Tracker liquidation/company workflows remain unchanged.
- No database migration, RLS/grant change, role/permission change, new dependency, training loop, gradient descent, backpropagation, or model-parameter update is introduced.


## 01A.6 correction record

The previous two-tab fixture labeled a same-scope cache reset as `workspace-transition`, then expected it to recover. That fixture conflated an explicit reset with an actual signed workspace change. The production transition behavior was intentionally terminal; the test setup was incorrect.

The corrected fixture uses `explicit-reset` for same-user, same-token, same-workspace recovery. It changes the authoritative fixture workspace for the real transition scenario and separately exercises actor, token, and sign-out changes. The implementation retains the one-retry bound and never replays an unknown or financial mutation.

No production database migration, permission, role, authorization, or financial workflow change is required.
