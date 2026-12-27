# CP-CHATROOM-MESSENGER-PARITY-01K — M11 group polls

## Reference and limits

Meta's [2021 Messenger announcement](https://about.fb.com/news/2021/08/messenger-10th-birthday/) confirms native group polls. The ordinary [Help Center article](https://www.facebook.com/help/messenger-app/627307411210372) was located but not accessible from this environment. Exact present-day signed Messenger controls and visual behavior remain unverified; the implementation is an APSYNTRA adaptation of the requested group-poll workflow, not a claim of exact parity. It supports a question, 2–10 options, one active vote per participant, changing that vote, live exact vote totals and a list of voters. No anonymous voting, added options after publication, multi-select, scheduling, pinning/forwarding of polls, AI or calling extension has been introduced.

## Architecture

The existing message composer creates a canonical group message through one signed RPC, using the existing client-message ID, sequence, recipients, membership and unread semantics. The poll and its choices are stored separately in private RLS-protected tables. Poll create replay requires matching original question and options. Desired-state voting checks the previous choice, so retries remain no-ops and stale changes get a bounded PT409 conflict. Private poll rows are never directly exposed through Data API. Poll text is immutable; normal message deletion retains its tombstone and prevents further vote access. Poll creation does not change the existing text/media draft. Ordinary message projections are unchanged; polls receive an additional versioned projection and an explicit `Poll: question` text fallback for cached clients and search contexts. The native timeline presents the raw question above its typed poll card. Votes only produce targeted existing private realtime hints, and loaded visible poll hints coalesce into a bounded signed read independent of messages, receipts and notices. No polling or per-message HTTP fan-out is introduced.

A signed group-only capability keeps earlier backends inactive; the tested migration is now registered. Existing history and access floors remain in force, including removed and rejoined participants.

## Validation gates

- Disposable PostgreSQL replay, exact one poll creation across concurrent retries, desired-state vote retries, group-only creation, stale conflict, malformed choices, normal history unchanged, deleted/hidden/rejoined/removed access, private ACL checks.
- Typed contract tests for input normalization, vote projection, legacy response compatibility, bounded batches and stale response reconciliation.
- Genuine disposable Auth/PostgREST/Realtime signed browser on existing native Chatroom entry point: actual composer, persistence after sign-in, exact vote totals, one signed vote write, one peer poll batch, zero history or receipt writes introduced by votes, duplicate creation/vote retries, desktop/mobile light/dark, no outsider vote/read.
- Final mainline CI, existing release workflow and 11 hosted checks remain separate promotion gates.

Candidate SQL: supabase/migration-candidates/cp-chatroom-messenger-parity-01k-polls.sql, SHA-256 `a8783e26013d5e2a0872c87ffeae9334b1d21f0375db9d10783e1f670aef498c`. Production schema activated as `20261227110608_cp_chatroom_messenger_parity_01k_polls.sql`, 16285 bytes, identical to this candidate. Ledger bytes and deployed database function bodies match this source; prior Chatroom rows and access fingerprints remain identical. Frontend promotion still requires final CI and the existing 11 hosted checks.
