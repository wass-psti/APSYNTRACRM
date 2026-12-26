# CP-CHATROOM-MESSENGER-PARITY-01B — Durable quoted replies

## Reference and scope

Meta's official [reply and reaction announcement](https://about.fb.com/news/2022/01/updates-to-end-to-end-encrypted-chats-messenger/) confirms replying to a specific message. This increment implements the durable quoted-message relation and composer workflow; it does not claim signed Messenger visual or gesture parity. Reactions, forwarding, broader search and conversation organization remain separate milestones. Live calling remains explicitly retired per CP-CHATROOM-01H; AI and model training are outside scope.

## Existing contracts and implementation

- The existing private message table gains a nullable source-message UUID. No data backfill or new table, role, direct table grant, Storage bucket, new polling or external service.
- Versioned signed text/media v3 reply send functions delegate the existing v2 transaction, preserving sequence/idempotency, mention validation, media object-lock order, recipient snapshots and notifications. The source must belong to the same conversation, precede the reply, be currently visible above the sender's history floor, and not be deleted on initial send. The same client ID with a different source is rejected. Exact retry of an already-persisted reply remains valid after source deletion.
- The existing message JSON projection adds a reply field; no new per-row API. Ordinary messages have null after activation. Older backends omit the field, so no reply actions are shown.
- The quote uses current signed source text (first 240 Unicode code points with an explicit truncation signal). Original source and reply bodies are never modified or copied. Source edits project changed text; deletion shows a tombstone. Rejoined/new/cleared users who cannot access the source see an unavailable placeholder with no source UUID, sequence, author or text.
- React/TypeScript/Lucide actions select or cancel a source without changing draft text. Original composer supports text and existing private media. Quote navigation focuses the exact source message if loaded; each user activation can request at most one older-window expansion using existing history pagination. No automatic history sweep.
- The qualified source is `supabase/migration-candidates/cp-chatroom-messenger-parity-01b-replies.sql`, SHA-256 `c03b01600a3e5dcd263ab8928458a6c7ced6dfde84b4fd3ae939116486b37311`. It follows the existing mentions-candidate workflow; see the exact activation ledger below.

## Acceptance gates

- Local actual native synthetic host: four desktop/mobile light/dark layouts, loaded 80 messages, explicit older jump consumes two history reads through the existing window contract, opening/cancelling/typing causes no history or send RPC, lost confirmation preserves the draft and exact retry payload, one unique persisted message in the fixture, deleted source tombstones and no horizontal overflow. Old backend displays no fake reply action.
- Local focused typed and regression tests, TypeScript, React build pass.
- Disposable PostgreSQL 17: exact signed-role source and reply relation, same-thread and history-floor checks, rollback of invalid attempts, edit/deletion visibility, media binding, unchanged access grants, four concurrent same-ID retries produce one unique message. These are wired into the existing mention CI workflow, not claimed before the actual run.
- Genuine disposable Supabase Auth/PostgREST/Realtime/Storage: two-account desktop/mobile interactions, signed persistence across a second login, one v3 send per message, exact private attachment bytes, denied nonparticipant/cross-thread write, bounded older-source jump, source edit/delete readback, physical input p95 under 100 ms, opposite themes. The existing signed voice/mention checks still run before reply-candidate activation.
- Final CI on the registered ledger copies, merge and 11 hosted checks remain separate stages. Backend activation is verified; the new frontend is not claimed live until the hosted release passes.

## Next after certification

Add scoped message reactions using the existing message window and private Realtime invalidation, one persisted reaction per actor/message, one signed write for add/remove/change, no per-message network fan-out.

## Production activation and exact migration history (2026-12-26)

After the exact signed disposable acceptance and 65/65 PR CI workflows passed, the owner approved both existing mentions prerequisite and M2 migrations. Both were applied sequentially to the established project, with exact source bytes unchanged.

- `supabase/migrations/20261226072538_cp_chatroom_02a_mentions.sql`: SHA-256 `0cec306d76d18d539914080cd2e399fc670f669604d07b0632a32f17be50f06f`; ledger MD5 `44c97302ed909d9451dd720b3bdb3d6f`.
- `supabase/migrations/20261226072601_cp_chatroom_messenger_parity_01b_replies.sql`: SHA-256 `c03b01600a3e5dcd263ab8928458a6c7ced6dfde84b4fd3ae939116486b37311`; ledger MD5 `12a6508ee7c734a14ba7063b183d0963`.
- 15 installed function bodies match the exact qualified SQL. Private helpers remain internal; public endpoints are available only to signed authorized callers. All seven existing Chatroom record-set fingerprints matched across both activations. No operational records or existing access grants changed; no calling migration reactivated. The registered sources are compared byte-for-byte in CI.
