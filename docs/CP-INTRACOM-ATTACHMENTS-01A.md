# CP-INTRACOM-ATTACHMENTS-01A — Native Attachment Management

## Scope

Add real file attachments to native INTRACOM discussion threads. The implementation extends the existing signed repository, command receipt, thread version and detail-read contracts. It does not introduce a second portal or a new role model.

## Data and Storage

- Metadata is persisted in \`intracom.attachment\`.
- Original file bytes are stored in the private \`intracom-attachments\` Supabase Storage bucket.
- The object path is workspace / thread / uploader / attachment UUID.
- The current file limit is 20 MiB per attachment.
- The attachment record retains the original filename, normalized MIME type, byte size, SHA-256 checksum, uploader snapshot and creation timestamp.
- Thread deletion cascades to metadata; Storage object cleanup is not part of this milestone.

## Upload and Retry

1. The browser validates the filename, MIME type and file size.
2. It calculates SHA-256 and uploads the original File bytes through the signed CRM session.
3. It reads the object back and verifies exact byte equality, size and checksum.
4. It registers metadata through the existing signed INTRACOM submit command using action \`attach\`.
5. The normal thread version, event and command-receipt lifecycle is retained.
6. If an upload response is lost, a retry reuses the same attachment identifier and accepts an existing object only when its bytes match exactly.
7. A stale discussion version is surfaced as a recoverable conflict; the next attempt reads the latest thread version.

The private Storage policies call the existing INTRACOM session and discussion visibility functions. They do not add roles or alter the existing discussion visibility model.

## Viewing and Downloading

- PDF and supported raster images (AVIF, GIF, JPEG, PNG and WebP) can be previewed in the portal.
- Other file types remain downloadable in their original format.
- Downloads are checksum-verified before the browser creates a download link.
- Preview uses a temporary Blob URL which is revoked when the preview closes or changes.

## Verification

The disposable acceptance flow applies the production migration to a local Supabase stack with Storage enabled. It creates a signed GoTrue user and real discussion, uploads PDF and PNG files, verifies persistence and idempotent receipt replay, previews both types, downloads and byte-compares both originals, reloads the discussion and checks responsive widths at 1440, 768 and 390 pixels.

Unit tests additionally cover interrupted upload recovery, mismatched retry bytes, corrupted downloads, invalid file metadata and session changes.

## Activation boundary

The migration and frontend are candidate source changes. The private bucket and its Storage policies must be applied to the production Supabase project before the hosted upload interface becomes operational. Production activation is a separate operation because it adds Storage access policies; the disposable acceptance workflow does not touch production.
