# CP-CHATROOM-MESSENGER-PARITY-01L — M12 group identity

## Scope and reference

Meta's [Group chats help index](https://fb.workplace.com/help/messenger-app/1759354747722950) lists naming and adding a group image. Its [2023 product announcement](https://about.fb.com/news/2023/01/expanding-features-for-end-to-end-encryption-on-messenger/) explicitly documents group profile photos. Exact current signed Messenger controls were not accessible; the APSYNTRACRM interface is a conservative adaptation, not a claim of visual identity. Existing group creation, membership, canonical CRM identities and workspace access are unchanged.

From Conversation details, an existing active group member can rename the group (1–80 Unicode characters), choose a raster image up to 5 MiB, save the profile photo, or remove the custom photo. The original group ID and its ordinary messages and attachments remain unchanged. Draft changes do not overwrite a newer peer change silently; compare-and-set versioning uses HTTP 409 and the user must review the latest version.

## Data and performance

- Existing conversation title remains canonical. A sparse private group-identity table stores only version and avatar metadata; old conversations receive version 0 without backfill.
- The existing signed list projection adds two keys for the group identity. Version 0 is explicit; absence remains a non-disruptive fallback for an inactive backend.
- A distinct five-part avatar path in the existing private Chatroom Storage bucket prevents collisions with four-part ordinary attachments. The existing restrictive guard helper delegates only this path to active group-participant validation; it retains ordinary attachment semantics unchanged. Authenticated GET only, no public or transferable URLs. Current registered photo is immutable. Superseded objects are not visible to other participants; the original uploader may discard its obsolete pending path. No administrative Storage deletion or new recurring cleanup is introduced.
- Upload uses the same immutable transfer helper as attachments; retries compare exact bytes. Registration is one signed RPC, replays unchanged values use zero database writes, and all membership checks reuse the existing group scope. Concurrent conflicts retain the draft.
- The active group header/details/list row share one authenticated image request, cached Blob and object URL per avatar version (no fetch of blob URLs or CSP change). The other conversation rows retain initials; fetching each image on list mount would violate the no-per-row-request requirement, and the existing Storage policy intentionally disallows bearer signed URLs. This bounded loading is an explicit deviation from Messenger's all-list-row visual behavior.
- Identity change emits a private metadata-only hint; no history, receipt, or mention reload is added. No polling or AI/calling features.
- The inactive candidate has not been applied to production.

## Acceptance gates

Combined CI executes the M1–M11 exact registered disposable PostgreSQL replay after both M12/M13 candidates are active, RLS/anonymous/member/pending/current photo checks, byte-safe signed group identity UI and canonical history invariants. Typed contract exercises path scoping and image limits. Signed browser acceptance measures one read per new rendered avatar per signed session and checks the actual image bytes, exact original file bytes, cross-session rename/replace/reset, stale draft retention, late avatar response isolation during rapid group navigation, desktop/mobile and light/dark. Actual signed evidence and full CI conclusions must be checked before promotion. M11 additionally extends the list projection: preserve both its pollSupported field and the new identity fields when reconciling the combined release. Do not activate or certify production from this draft alone.

## Combined M12–M13 candidate reconciliation

The tested standalone M12 candidate is re-replayed with the exact installed M11 poll projection. The sole SQL source difference adds `pollSupported` with the existing group predicate to the signed conversation list, without changing the identity/storage logic or existing fields. Revised candidate SHA256 `0bb6d7a7bdedac9d14fbe3c8c412b0c49af895dfeff75a7907692c9f150f7800`. Combined workflow `CP Chatroom M12-M13 combined acceptance` tests both candidates, then reruns M10 customization and M11 polls on the same signed disposable stack. M12 SQL and signed tests explicitly verify that its identity projection retains `pollSupported`.
