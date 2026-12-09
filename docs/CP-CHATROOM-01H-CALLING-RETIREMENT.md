# CP-CHATROOM-01H — Live calling retirement

Remove live Calls; retain asynchronous voice messages, ordinary messaging, contacts, groups, attachments, receipts, existing Stories placeholder, and workspace/session behavior. This supersedes incomplete live calling acceptance and cancels proposed TURN work.

The client no longer creates WebRTC peers, calls the seven calling RPCs, processes call-specific Realtime events, or exposes call navigation/actions. Existing document/media browser coverage remains active. New signed voice-message acceptance exercises actual disposable Auth, PostgREST, Realtime and Storage with no peer creation or call RPCs.

Historical migration sources and records are retained. The separate SQL retirement candidate revokes only the seven authenticated calling RPC grants and checks effective privileges. It must not be applied until the frontend is deployed, no unterminated calls or signals remain, and explicit production activation approval is received. Reconciliation follows actual activation.

Operational acceptance remains pending until the release is hosted, voice messages pass, and stale clients cannot invoke calling endpoints. No paid services or model training dependencies.

## Production activation — 2026-12-09

The exact approved 1,734-byte retirement candidate was applied and registered once as `20261209140100_cp_chatroom_01h_retire_calls`. SHA-256: `a6b185bcb6adca391a2b3c471006b629c947c0d2ec3855bb3b4ddd2c437d654c`.

- Production ledger: 446 to 447 registrations, exactly one retirement entry.
- Before and after: six historical calls, identical history fingerprint; zero unterminated calls, retained signals and observed in-flight calling queries.
- All seven calling RPCs now deny authenticated and anonymous execution. All 16 non-calling RPC definitions and grants, the Realtime receive policy, both original calling migration checksums and private media bucket configuration are unchanged.
- PR #1300 deployed successfully in workflow 48279153208. Both that artifact (16271037916) and successor artifact 16271254912 have 975/975 independently verified files. Current hosted assets matched 14/14; fresh signed Chatroom exposes zero call controls and retains voice recording.
- Canonical SQL registration in this change does not execute the production migration again. The historical replay baseline retains its original snapshot and lists the new version as post-baseline.
- Final physical hosted voice-message send and recipient playback remain pending independent operational acceptance.
