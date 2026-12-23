# CP-FRT-REFERENCE-02E — candidate read contract

Candidate only; not an active migration. Adds bounded signed projections of comments, audit, attachment metadata and attachment counts, without direct table grants, changes to RLS, storage policies or prior functions. Uses the existing active workspace/request visibility semantics. Audit returns known display fields; files without a request-bound stored object of matching size remain visible without a download path.

Disposable PostgreSQL 17 tests use synthetic fixtures and rollback before the original voucher suite; the safe list in this fixture is a minimal test double. Native signed PostgREST and Storage round-trip, frontend integration and production activation remain pending. Explicit approval is required before production activation.
