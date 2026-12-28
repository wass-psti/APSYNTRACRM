# CP-GLOBAL-REFRESH-02D — Chatroom foreground and receipt coordination

## Demonstrated overhead
In the same production-renderer browser fixture, 60 clustered visibility,
focus and online wake events on the previous shared-refresh revision generated
61 conversation-list calls, one history-window call, and two redundant receipt
calls. The signed receipt RPC already advances the delivered watermark when
marking read. Repeating confirmed receipts on unchanged message sequence does
not improve data freshness.

## Scoped correction
Collapse a wake cluster through the existing three-second foreground
cooldown. Retain the 30-second Chatroom fallback, genuine Realtime hints and
reconnect recovery. Pause while hidden/offline and resume immediately when
visible/online again. No new timer or polling interval.

Use a signed receipt watermark scoped to the API, user, workspace,
conversation and selected thread generation. A visible thread sends the
existing read acknowledgement (which advances delivered and read together);
a hidden thread only sends delivered. Skip only already confirmed sequences.
A failed read falls back to delivered and remains retryable. Do not reuse
watermarks across signed scope or conversation changes. Keep the existing
message, history, reaction, mention, pin and album projections.

## Acceptance
- Four real Chromium fixture layouts: 60 wake events produce one list and
  one history read, with zero duplicate receipt calls after an acknowledged
  sequence. Verified baseline above was a desktop fixture, not live traffic.
- Twenty unchanged history reloads produce no additional receipt call; a new
  visible message generates one signed read receipt.
- Hidden delivery and later visible read, transient failure, overlapping
  reloads and stale thread guards pass. Existing receipt SQL and signed role
  contracts remain unchanged.
- All existing frontend, signed Chatroom and hosted deployment checks pass.
