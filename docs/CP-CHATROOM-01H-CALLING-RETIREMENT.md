# CP-CHATROOM-01H — Live calling retirement

Remove live Calls; retain asynchronous voice messages, ordinary messaging, contacts, groups, attachments, receipts, existing Stories placeholder, and workspace/session behavior. This supersedes incomplete live calling acceptance and cancels proposed TURN work.

The client no longer creates WebRTC peers, calls the seven calling RPCs, processes call-specific Realtime events, or exposes call navigation/actions. Existing document/media browser coverage remains active. New signed voice-message acceptance exercises actual disposable Auth, PostgREST, Realtime and Storage with no peer creation or call RPCs.

Historical migration sources and records are retained. The separate SQL retirement candidate revokes only the seven authenticated calling RPC grants and checks effective privileges. It must not be applied until the frontend is deployed, no unterminated calls or signals remain, and explicit production activation approval is received. Reconciliation follows actual activation.

Operational acceptance remains pending until the release is hosted, voice messages pass, and stale clients cannot invoke calling endpoints. No paid services or model training dependencies.
