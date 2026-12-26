# M5 — Personal conversation archive

Reference: [Meta's Archived Chats announcement](https://about.fb.com/news/2021/05/better-ways-to-express-yourself-new-messenger-features/) confirms an archive for inactive threads with history available later, including on mobile. The APS implementation provides explicit Lucide archive/restore actions and an Archived Chats folder on desktop and mobile. A newly committed message returns the conversation to active chats; replays do not. Current signed Messenger visuals/swipe interaction were not verified.

- The signed list projects only the requesting participant's archive state and revision in the existing batched response. Archived conversations remain accessible to search, deep links, sharing, and other participants. Archive neither deletes nor clears history, alters existing message receipts, nor changes Storage access.
- One desired-state signed write verifies workspace, active membership, archive revision and message sequence under the existing conversation lock. Same-state retries are no-ops. Stale opposite requests receive PT409. Personal archive invalidation is private to the actor's sessions and refreshes only the list. No separate polling or per-row reads.
- The existing message insertion hook restores archived participants regardless of text, media, quote, or forward; membership removal and delete-for-me do not retain stale archive state. No new role, policy, or history floor.
- Acceptance: signed group/direct isolation, cross-session archive/restore, exact attachment downloads and retained message identity, incoming-message restore, no duplicate changes, denied nonmembers, responsive light/dark controls, unchanged M1–M4 and all 11 hosted checks. Candidate passed all 25 staging CI workflows and was explicitly approved for activation.

## Production activation

Activated once at `20261226153037`; ledger contains the exact 6,003-byte candidate (SHA-256 `00b3665284dc241669694610a09c94faf1749af0baa20d1bda62af2ef28cf60b`). All four installed function bodies match the tested revision. All nine pre-existing Chatroom record sets retain exact fingerprints, and all 73 participant rows default to unarchived with version zero. Existing table grants/RLS and all other Chatroom functions are unchanged. Final CI and hosted release certification remain required.
