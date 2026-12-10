# CP-CHATROOM-02A.1 — Native mention foundation

Inactive migration candidate; no production activation. Prior live calling retirement remains unchanged.

## Contract

- Flat occurrence array: userId (CRM UUID), displayName (snapshot), start and length (zero-based Unicode code points in the exact trimmed persisted body). No inference from email or unselected @ text.
- One private relationship per message recipient with ordered occurrence ranges, introduction revision and independent read timestamp.
- v2 send/edit/media RPCs delegate existing v1 transactions, preserve lock ordering and compare canonical initial payload on retry.
- Existing v1 reads gain an additive mentions array; v1 plain-text edits clear stale ranges when the text changes. Deleted messages clear relationships. Retained recipients keep read state on v2 edits; reintroduced recipients get the new revision.
- Recipient snapshots and existing visibility floors remain authoritative. Self-mentions do not create recipient relationships. Previously selected historical names may be retained; new selections must match current participant names.
- Unread listing and exact-revision acknowledgement use existing signed membership checks and Realtime invalidations. Ordinary message read state remains separate until the composer/indicator integration.
- Storage uploads retain the existing lifecycle; message and mention records commit atomically. No new role, library, external service or calling runtime.

## Findings mapping

| Findings | Foundation or subsequent coverage |
|---|---|
| F02–F04, F08, F12, F15, F19–F20 | Typed occurrence contract, persisted recipient relationships, normalized retries, legacy projection |
| F05–F06, F10–F11, F14, F17, F21 | Foundation read state, membership floor, deletion cleanup, existing invalidations; indicators and cross-device UI in 02A.3 |
| F09, F13 | Versioned edit and media send; UI integration in 02A.4 |
| F01, F07, F18 | 02A.2 composer, keyboard and mobile interaction |
| F16 | 02A.3 exact-message navigation using sequence |
| F22 | Existing v1 APIs retained; phased rollout in 02A.5 |
| F23 | Disposable SQL, typed unit and concurrency tests; signed browser and hosted acceptance later |
| F24 | Independent native Chatroom data model, no cross-module notification dependency |

Qualification evidence pending. No production migration registration or composer activation in this phase.
