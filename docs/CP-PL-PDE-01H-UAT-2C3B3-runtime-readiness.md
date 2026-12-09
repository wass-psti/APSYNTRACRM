# CP-PL-PDE-01H-UAT.2C.3B.3 — runtime activation boundary

This is an inactive, qualification-only Node runtime candidate. The current Worker serves static assets. No production runtime, route, storage bucket, migration, database account, or credentials are provisioned by this change.

## Runtime requirements

- Node 22 with native TypeScript stripping, isolated pinned dependencies installed using `npm ci` in services/project-leads-documents, and Poppler pdftotext.
- Private ClamAV TCP service and dedicated private S3-compatible bucket; signed GET endpoint reachable from the browser over HTTPS, no anonymous reads.
- Existing Supabase GoTrue verification endpoint, existing signed Project Leads context, and server-only PostgreSQL connection capable of invoking the qualified private functions.
- A single approved processing deployment with a private persistent journal directory (0700), existing persistent volume, and exclusive operational ownership.
- A trusted same-origin proxy forwards only POST /APSYNTRACRM/api/project-leads/documents to the loopback Node listener, preserving the original bearer, query and body. Do not forward client credentials to an arbitrary destination. The existing CRM host accepts an explicit documentBinding; its default remains null.

The entrypoint is `node --experimental-strip-types services/project-leads-documents/server.mjs` on the approved host, not a local application setup or production activation instruction. Its configuration names are DOCUMENT_DATABASE_URL, DOCUMENT_AUTH_URL, DOCUMENT_PUBLISHABLE_KEY, DOCUMENT_JOURNAL_DIR, DOCUMENT_PORT (default 8788), S3_ENDPOINT, S3_PUBLIC_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, optional S3_SESSION_TOKEN, CLAMD_HOST, CLAMD_PORT, and optional PDFTOTEXT_PATH. Values belong to the approved host's secret/configuration manager, never the repository.

## Reconciliation

Before object PUT, fsync a private journal intent. On successful commit or confirmed rollback cleanup, clear it. Failed cleanup, uncertain PUT or unknown commit outcome remains durable across reopening. A timed-out PUT remains reviewable even if its immediate DELETE succeeds, because an upstream write could settle late. If journal completion fails after COMMIT, never delete the committed object. If journal initialization fails, do not start an upload. Inspect pending entries while uploads are quiesced; compare storage keys against authoritative stored_files using the existing trusted database connection. Referenced objects must be retained. Absence of a row does not authorize automatic deletion: establish transaction finality and object status first. This implementation provides persistence and read-only classification, not automatic orphan deletion or a production operator console.

## Activation gate

- Prior signed-browser and native-registry qualification: workflows 48217250170 and 48217250207.
- Independently rechecked production ledger 430, projection registration once, 43 associations, one enabled, original client v2, lead v5, zero native document functions and active client-library documents.
- Approved historical projection must not be reapplied. Its SHA-256 is 83e304d5b2852eb11f80059c180499c45c5349dcc9ec681eea2d5392d2dd354e.
- Document candidate remains 8641 bytes, SHA-256 9aa995132f28b800361e74f139aa1e35108097215ecfdef079353170b0d6e9ef, blob f8209295790a291abeaf85b0de1b943d6d9b9002. No activation until the exact production host, route, storage and database binding are qualified and approved.
- Production authenticated UI remains on metadata fallback until explicit binding. Verify existing CSP and release routing in the chosen production topology, without broadening authorization. Complete genuine client-detail acceptance on the existing synthetic record; no fabricated production document records.
- Desktop Commander returned no connected devices. R7 remains open at 8/9. R8 not started.

## Authoritative recovery review

On the approved host, with uploads quiesced, execute `node services/project-leads-documents/review-recovery.mjs` using the existing private runtime database configuration and persistent journal directory. The review uses a parameterized read-only repeatable-read transaction over all stored-file references, including archived records. It retains the journal, never removes storage objects, and never adds a public endpoint. A missing reference requires operator investigation; it does not establish permission to delete. The disposable browser suite tests an abruptly terminated child process, reopened journal, actual database references, original binary integrity and unchanged metadata/audit counts. Production volume and operator access remain subject to host qualification.
