# CP-CHATROOM-MESSENGER-PARITY-01A — Shared media navigation

## Reference evidence and scope

Meta's public [Messenger HD photos, shared albums, and file-sharing announcement](https://about.fb.com/news/2024/04/hd-photos-shared-albums-and-more-on-messenger/) confirms the conversation Media entry and media discovery. Its [reply and reaction announcement](https://about.fb.com/news/2022/01/updates-to-end-to-end-encrypted-chats-messenger/), [mentions and reactions announcement](https://about.fb.com/news/2017/03/introducing-message-reactions-and-mentions-for-messenger/), [forwarding announcement](https://about.fb.com/news/2020/09/introducing-a-forwarding-limit-on-messenger/), and [message-editing, receipts and voice improvements announcement](https://about.fb.com/news/2023/12/default-end-to-end-encryption-on-messenger/) establish other functional reference areas.

These are public official reference features; signed Messenger UI and exact current navigation/appearance have not been verified. Facebook's Help Center blocked the public fetch. This is not certification of exact Messenger parity.

| Area                       | Existing APSYNTRACRM                                                                              | Next action                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Conversation navigation    | Direct/group, Contacts, All/Unread/Mentions/Groups, loaded search, responsive list/thread/details | Compare signed Messenger layout before claiming visual parity                                              |
| Group management           | Create groups, add/remove members, existing authority                                             | Retain existing contracts and test user/member transitions                                                 |
| Messaging                  | Text, mentions, edit/delete own message, delete conversation for me                               | Preserve history/contracts; durable quoted replies next                                                    |
| Reactions                  | No persisted message reaction contract in current source                                          | Add signed reaction persistence and realtime reconciliation after replies                                  |
| Forwarding                 | No persisted forwarding contract                                                                  | Separate scoped, exact-byte transfer candidate; no cross-conversation object path reuse                    |
| Media                      | Signed attachments/images/voice, local document previews, original downloads                      | Add conversation-level shared-media index in this candidate; shared albums and HD transfer remain separate |
| Search                     | Conversation preview/title search and current loaded-window message search                        | Broader signed history search with bounded queries, if confirmed                                           |
| Read/delivery              | Existing counters and realtime invalidations; visible-page refresh every 30 seconds               | Preserve; do not claim avatar receipts, typing or presence parity                                          |
| Calls                      | Explicitly retired by CP-CHATROOM-01H, seven calling RPC grants revoked                           | Do not reintroduce                                                                                         |
| Consumer-specific features | AI, E2EE architecture migration, disappearing messages, GIF service, social discovery             | Outside this increment; do not add fake controls or change access/architecture                             |

## Implementation

Conversation Details offers a collapsible Media & files section, using only the authorized loaded message window. It lists exact attachment metadata in reverse message order and filters existing content types. Deleted messages never appear. The panel renders at most 30 rows at a time initially, with a local Show more action. It labels counts as loaded, not as an unsupported complete-history total.

The explicit Load older messages action reuses the existing window-pagination contract; opening/filtering the panel does not issue a new history RPC, Storage read, polling timer or write. Selecting a listed attachment closes Details, focuses the original message, and uses the existing original preview/download actions. No new database migration, permission, storage bucket, shared asset upload, media duplication, or new dependency is introduced.

## Acceptance

- Existing Chatroom unit tests, TypeScript checks, build and document media workflows remain intact.
- Synthetic actual host acceptance uses the signed-contract fixture with more than 50 messages and verifies zero additional history/media requests on opening, explicit older-window loading, accurate counts/filters, original message focus on desktop/mobile, byte-identical download, and no horizontal overflow in light/dark.
- Run the full PR CI and established 11 hosted checks before claiming live.
- Production signed multi-account runtime and current signed Messenger visual parity remain separate certification, not inferred from fixture results.

## Recommended sequence

1. Complete 01A shared media and release verification.
2. 01B durable quoted replies: same-thread scope, explicit source relation, preview tombstone on deletion, one signed send, no duplicate writes, existing ACL and history intact.
3. 01C reaction persistence: one reaction per user/message, atomic update/remove, batched metadata in existing message window and realtime receipt, desktop/mobile controls.
4. 01D forwarding and conversation media management: signed source/destination scope; exact copied bytes and explicit forward provenance, no cross-thread path bypass.
5. 01E broader search and organization, then signed Messenger interaction and visual comparisons. Implement only confirmed compatible features and preserve the explicit calling retirement.
