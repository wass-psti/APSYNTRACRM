# CP-CHATROOM-01E — Attachments, images and voice messages

Add a capability-gated composer for file attachments, inline images and recorded voice messages in existing direct and group threads. One media object per message, optionally with a text caption; maximum 20 MiB per object. Existing text-only clients see a nonempty descriptive fallback. Native MediaRecorder captures audio only on explicit user action, with stop, cancel and local preview.

The additive migration defines a private Chatroom-only bucket and immutable message media metadata. Existing send and receipt allocation run in the same transaction as metadata registration. Stable client IDs and byte-verified upload retries avoid duplicate messages. Private authenticated downloads enforce current membership and the existing join/clear boundary. Deleted messages do not project media. Restrictive Storage policies are scoped to the new bucket because pre-existing permissive legacy policies can apply across buckets. Other applications and roles are untouched.

Production activation requires the exact migration, passing full migration replay and release checks, and a disposable real Supabase Storage HTTP test (upload/download, pending discard and denied cross-conversation access). The SQL test models Storage metadata/RLS and is not a substitute for real Storage HTTP acceptance. Browser fixture tests use synthetic files and fake microphone audio, not production accounts. Final acceptance requires signed sender/recipient tests, reload, deletion, device microphone permission behavior, and historical integrity. Retain deleted committed objects under the existing message retention semantics; no physical purge is introduced. Pending cleanup is attempted through Storage; orphan reconciliation after network interruption must be validated before activation.

No new npm dependencies, CRM roles, authentication changes or model training.

### Storage finalization concurrency

Storage v1.82.1 locks the object, rolls back an RLS permission probe, then performs the authorized deletion. The media send RPC takes the object row lock before the conversation lock so a discard cannot race message registration. The two-session disposable PostgreSQL regression covers both lock acquisition orders. This is not a substitute for signed Storage HTTP acceptance.
