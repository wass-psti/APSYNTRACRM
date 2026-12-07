# CP-CHATROOM-01B

Persistent private and group text messaging. The directory uses active CRM membership and exact DDA UUID joins. The dedicated private tables are not the FM1 ticketing tables. The signed RPC contract persists messages, assigns thread-local sequence numbers, supports idempotent retry, and uses monotonic receipt watermarks. Realtime sends per-user invalidation hints without message bodies.

## Release gates

This backend candidate must pass disposable PostgreSQL, actual signed RPC and two-session Realtime acceptance before production activation. Frontend integration, responsive acceptance and deployment remain required. No platform role or membership changes are included. No new packages or training functionality are required.
