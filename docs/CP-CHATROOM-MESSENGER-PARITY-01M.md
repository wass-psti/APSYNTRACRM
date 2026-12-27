# CP-CHATROOM-MESSENGER-PARITY-01M — M13 shared albums

## Reference and scope

[Meta's official Messenger announcement, April 9, 2024](https://about.fb.com/news/2024/04/hd-photos-shared-albums-and-more-on-messenger/) confirms group-chat shared albums: start from multiple selected composer photos or an existing photo, add to existing albums, rename, inspect, remove entries and download photos/videos through Media. Adapted controls use the existing APSYNTRA composer, attachment actions and Media & files panel. A current signed Messenger visual inspection is not available; exact stylistic parity is not claimed.

Albums reference existing authorized, immutable message attachment metadata. Existing files are not copied. Removal changes the association only. Deleting the source message through the existing chat action hides its album reference and denies retrieval under the original Storage policy. New files use the existing immutable sendMedia registration and stable per-file client UUID, then the selected album associations are committed in one signed desired-state mutation. If a network error interrupts creation, retry reuses previously shared source messages; cancellation preserves already-sent media. Original ordinary composer draft is independent.

## Data and runtime design

- Two sparse private tables, RLS enabled, no direct authenticated/anon grants. Existing member identity, group ownership, permissions, storage policy, message projection, history and receipts are unchanged.
- List and detail are cursor-paginated 30 records; mutation accepts up to 30 items per batch. No new periodic reads or per-item network fan-out; preview retrieves one explicitly selected original.
- Existing signed group check, per-conversation lock, active/nonhidden member history floor and source sequence filter. Album anchor is the earliest original source sequence on creation; no album/name/attachment access for members whose history floor excludes that anchor. Removed/rejoined/cleared-history users cannot restore older media access.
- Client-generated album UUID + original canonical creation payload allows exact lost-response replay. Versioned add/remove/rename use desired state, no-op before stale version check, conflicts PT409. Peer changes do not silently overwrite open editor drafts.
- Realtime album hints use the existing signed private user channel, positive sequence only; refresh is scoped to open album UI, with no receipt or message-history refresh. Source deletion hints refresh an open album only if its loaded source sequence matches. Reconnect reloads a mounted album UI.
- Existing upload size and MIME contract; supported native images and common video MIME types, original bytes preserved (no transcoding). For a media type the current browser cannot play, the original remains downloadable.
- No AI, calls, new dependency, role, or access model.

## Acceptance gates

Candidate file `supabase/migration-candidates/cp-chatroom-messenger-parity-01m-albums.sql`, SHA256 `698e58ee64ad5156d494ea85aa9e349e8265294eda1449d51d7779179bee0397`. Production migration activated exactly once after the authorized combined 63/63 CI gate. Exact ledger migration `20261227114709_cp_chatroom_messenger_parity_01m_albums.sql` (10,914 UTF-8 bytes) was verified against the tested source; existing thirteen Chatroom table and Storage fingerprints/ACLs remained unchanged. Both new album tables are empty, RLS-enabled and postgres-only. Frontend deployment and 11 hosted checks remain separate.

Run `CP Chatroom M13 shared albums` (dedicated PostgreSQL 17 replay, signed GoTrue/PostgREST/Storage/Realtime native React host browser). SQL fixture covers retry, duplicate references, shared add/rename/remove, unchanged history and original storage, stale conflict/invalid source, removed/rejoined/deleted source denial, private ACL. Signed browser covers actual image/video byte equality, create selected files, source-photo create, peer add/remove/rename synchronization, no extra message-history/receipt reads, original composer draft persistence and ordinary sending, rejoin denial, 1440/390 light/dark. Existing workflow/host acceptance remains mandatory. Production deployment must be separately certified by all 11 hosted checks and exact assets after staged acceptance.

Initial independent signed and SQL acceptance passed (workflow 52098013209; PostgreSQL job 161092114479, 34/34 tests; signed browser job 161092114814: 68-byte photo, 561-byte video, four responsive layouts, no peer history reads). Follow-up strengthens selection-bound mutation safety and deterministically holds an old album detail request while selecting and renaming a different album; confirm only selected identity changes before certification.

## Combined release gate

The independent exact M13 candidate remains unchanged. The combined workflow `CP Chatroom M12-M13 combined acceptance` applies exact registered M10/M11 plus both new candidates before running signed identity and album cases. An additional same-group case renames the album-containing group through the actual identity form, confirms peer title synchronization, verifies poll capability and original media object paths stay identical. M10 and M11 are then reverified on that same stack.
