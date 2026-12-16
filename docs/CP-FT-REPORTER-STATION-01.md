# FuelTrans reporter ticket station selection

The registry-only Create Ticket form prevented client reporters from submitting because its only station read is reserved for internal Station Manager roles. PR #1615 updates the acceptance fixture for the current behavior; it does not restore reporter functionality.

This draft adds a ticket-only station feed for existing client reporters who already have edit eligibility for their own network. The server chooses the network using the same active client membership helper as ticket creation. Only station ID and name are projected; there is no caller-provided network, Station Manager grant, free-text station field, or change to ticket writes. The internal picker continues to use the existing Station Manager contract.

## Gates before release

- The SQL is an unregistered candidate. Load setup, candidate, and assertions in that order in an empty disposable database. The fixture verifies projection for all four networks and denial without existing edit or client scope; the real migrated PostgreSQL fixture must verify policy parity too.
- The client test uses the installed picker function to verify registry selection and zero Station Manager calls for a client reporter.
- Before production, execute a real signed client ticket-create, L1/L2 handoff and cross-client denial in a disposable workspace using the candidate RPC and original Station Manager RLS. Keep old ticket data and permissions unchanged.
