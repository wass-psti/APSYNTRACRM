# CP-PL-PDE-ACT-03.9 — Native tender documents

Supersedes dedicated production runtime activation (ACT-03.8) for tender documents. No additional server, paid subscription, Cloudflare document proxy, native antivirus executable, PDF extraction executable or filesystem journal is intended.

## Candidate

Use the existing signed CRM session and Supabase Storage directly. Preserve the existing 5 MiB PDF/DOCX/XLSX contract, private immutable object paths, PostgreSQL tender version lock, attachment history and audit record. The new Storage bucket and RPCs are inactive migration candidates, not registered production migrations. The frontend integration is disabled by default until qualified and activated together.

The browser validates file name, size, MIME and basic file signature, calculates SHA-256, reads the uploaded object back and compares original bytes before committing metadata. The database independently checks object ownership, existence, MIME and size and atomically updates the existing tender, file and attachment records. Downloads verify the saved checksum before creating a browser download URL. The checksum is browser-derived; this does not establish server-side cryptographic attestation or antivirus scanning. New native rows deliberately record scannedAt=NULL and no extracted text. Previously scanned records are retained. No change to existing role capabilities is intended; bucket-scoped policies reproduce the existing signed tender access checks.

Storage objects are persistent recovery evidence. If a PUT or commit outcome is uncertain, do not delete objects automatically. Reconcile unreferenced native objects against stored_files after uploads have quiesced; preserve committed versions. Refresh the tender before retrying a failed commit. No filesystem or new journal database.

## Qualification and activation

Focused Node 22.16.0 isolated transport tests: 10/10 passed on exact repository blob identities (transport 78191189b68840e6648dfb88f128e2e61388a72f, tests 612ff533b9830f9479fa9dd77a5599c63bb65fef, workspace helper 18ae5289aa851b5063dbfebb748fa9a21deaec92; synthetic configuration and mocked Storage/RPC). These do not verify SQL or live Storage.

Before activation: apply the inactive SQL only to disposable PostgreSQL/Supabase, verify genuine signed uploads and original-byte retrieval, version history, concurrent stale-write rejection, role/workspace/session isolation, immutable objects, error handling and reconciliation; verify whether any existing legacy tender objects require continuity handling. Run existing application regression/build gates. Qualify the grouped changes and obtain explicit approval for exact production Storage/database activation. Register only a new approved migration, never reapply ACT-01/02/03. Enable native tender documents only with the registered database contract and verify designated hosted UAT.

Existing library/RFQ/issued-quotation document workflows remain unchanged; do not activate or delete their existing implementation. Customer email and quotation scheduler remain deferred. No production mutation or infrastructure provisioning.
