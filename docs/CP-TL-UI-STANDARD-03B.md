# CP-TL-UI-STANDARD-03B — Signed TradeLink Analytics Cold-Load Recovery

**Status:** IMPLEMENTED — awaiting consolidated CI qualification and hosted acceptance  
**Branch:** `cp-tl-ui-standard-03b-signed-context-20261211-v2`  
**Base:** `f24fa6ba27776524dc6dbe0a5cc63ab585dd9027`

## Objective

Reproduce and correct the intermittent signed TradeLink Analytics cold-load failure while preserving the completed CP-TL-UI-STANDARD-03A implementation.

## Baseline reproduction

Using the existing signed Chromium session and the production URL `#/tradelink/analytics`:

- Direct load 1: passed.
- Direct load 2: passed.
- Direct load 3: failed with `TradeLink native application access is unavailable: Signed workspace context changed during loading.`

The failure occurs during native application context initialization, before the Analytics summary is rendered. Successful loads displayed the six Analytics KPIs, financial summaries, tax summary and receivables aging.

## Root cause

`BoardCacheChannel` delivers same-user/same-workspace board-cache invalidation hints. A workspace-wide hint has `boardId: null`.

The application previously passed that hint to `DomainApi.invalidateBoardCache()` without specifying `invalidateContext: false`. The default also advanced `contextReadGeneration`, which can cancel an in-flight `wm_auth_access_context` read. The native application resolver retries one invalidated read for the same signed session; repeated overlapping hints can exhaust that retry.

A board-cache hint does not represent a session or workspace transition. The existing signed reconciliation remains responsible for refreshing current context and native application data.

## Correction

- Added `invalidateBoardCacheFromHint()` to make cross-tab cache invalidation explicitly preserve signed workspace-context reads.
- Updated the application callback to use the helper.
- Board snapshots are still invalidated, including all snapshots for a workspace-wide hint.
- Explicit session/workspace invalidation and existing signed reconciliation remain unchanged.
- Added regression coverage for repeated workspace-wide hints during a pending native TradeLink context read and for actual cross-tab channel delivery.

## Scope preservation

- No database migrations or production data writes.
- No changes to application roles, permissions, RLS, or native resolver contracts.
- No changes to TradeLink document persistence, quotation approval, PDF generation, Activity, Analytics presentation or editor workflows.
- No training, gradient-descent, fine-tuning or model-parameter update paths.

## Acceptance criteria

1. Repeated cross-tab board-cache hints do not advance `contextReadGeneration`.
2. The in-flight signed native TradeLink context read completes without unnecessary retry.
3. Board cache generation still advances and board snapshots are invalidated.
4. Signed identity/session changes retain their existing invalidation behavior.
5. Existing native context retry, token-rotation and repeated-invalidation tests pass.
6. Production direct Analytics cold loads pass 5/5, including a hard refresh.
7. Activity/Analytics in-app navigation passes without context errors.
8. Production deployment is verified against the exact merged `main` commit and Worker version.
