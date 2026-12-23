# INTRACOM directory reconciliation (01B.3.2)

Candidate only. Preserve the three approved activation SQL files byte-for-byte. Apply this additive candidate after the signed RPC source only after exact validation and production authorization.

- Match active Work Management accounts by UUID, never name.
- Map the eight known TimeTracker labels to existing INTRACOM/DDA IDs (OJT remains OJT_PENDING). An absent TimeTracker assignment falls back to DDA; an unrecognized nonempty label is unresolved.
- GA is an INTRACOM-only canonical ID for the General Administration catalog entry, not a DDA or TimeTracker mutation. The HR ID retains the restricted audience.
- Reuse the existing six public RPCs, eight private tables and explicit posting, moderation and reporting grants. No seed grants, personnel writes or new public endpoints.
- Preserve company from DDA when available; do not invent an office. All directory, attribution and owner validation reads use the same projection.
- Validate the two private views and six replaced internal functions on the existing disposable PostgreSQL and signed GoTrue workflows. Before activation, reconcile live account mapping and approve the exact additional migration and operational assignments. Never publish employee names or UUIDs in repository evidence.
