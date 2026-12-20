# Read-only production migration reconciliation — 2026-12-20

Two board-specific ledger versions absent from GitHub's replay directory were
read directly from the hosted Supabase migration catalog. The two
`.sql.txt` files are exact UTF-8 copies of the database's
`array_to_string(statements, E'\\n')` projection, including line endings;
MD5 and byte SHA-256 were independently verified. This projection is **not**
a runnable migration: statement separators may not be present. The ledger
statement counts, digests, and function catalog results are recorded in
`catalog-receipt.json`.

The last definitions of 12 public RPCs and one private helper in the original
R143D1 candidate have matching whitespace-normalized function body hashes in
production. Execution was available to authenticated users for the 12 public
RPCs, unavailable to anonymous users, and unavailable to both roles for the
private helper. This is a catalog snapshot, **not** proof of application-level
authorization, full schema equivalence or successful signed browser execution.

Item ID read/configure RPCs were absent; their local candidate is retained but
not activated. No production writes, migration repair, or replay took place.
Do not run these archives or modify migration history to eliminate drift.
A replayable, dependency-checked reconciliation migration remains a separate
release gate, including disposable database acceptance and preservation checks.
