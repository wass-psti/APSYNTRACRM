# CP-INTRACOM-ATTACHMENTS-01 — Add Attachment

## Objective

Deliver real file attachments in the native INTRACOM Portal. Users can attach files to a discussion, retrieve the original file, and preview supported formats inside the portal without first downloading the file manually.

This work takes priority over the deferred CP-INTRACOM-06A.3 Realtime transport enhancement.

## Existing implementation findings

- The production INTRACOM thread and reply repository is active, but it has no attachment metadata relation or attachment Storage bucket.
- The existing Chatroom implementation already provides a private Supabase Storage transfer pattern, upload retry reconciliation, original-byte verification and a document preview component.
- Existing image, PDF, text, CSV, Office and OpenDocument preview parsers are reusable. The Chatroom media bucket and its access policies are not reused or changed.
- Existing signed INTRACOM session, workspace, department read and posting contracts remain the source of access decisions.

## Implementation

- Add a dedicated private intracom-attachments Storage bucket with a 20 MiB per-file limit.
- Add one intracom.attachment metadata table linked to existing INTRACOM threads.
- Add two signed RPCs: list thread attachments and register a completed upload.
- Upload files directly to Supabase Storage using the current signed CRM session.
- Verify Storage ownership, MIME metadata and size before registering the attachment.
- Calculate SHA-256 at upload and verify the original downloaded bytes before returning them to the portal.
- Add an Add Attachment interface to the native thread detail page, including multiple-file selection, upload progress, retry, file details, Preview and Download.
- Reuse the existing Chatroom preview component for images, PDF, text, CSV, DOC/DOCX, XLS/XLSX, PPT/PPTX, RTF and OpenDocument formats. The viewer provides bounded local content previews; unsupported formats retain original-file download.
- Preserve current thread commands, RPC signatures, notification behavior, workspace and role assignments.

## Measurable acceptance criteria

| ID | Acceptance |
|---|---|
| M1 | New migration applies once and creates the private bucket, attachment table and two signed RPCs. |
| M2 | Existing signed INTRACOM users can upload multiple files up to 20 MiB each to an existing open thread. |
| M3 | File metadata is registered only after Storage confirms object ownership, size and MIME metadata. |
| M4 | Attachment list persists across page refresh and a separate signed session that can read the thread. |
| M5 | Download returns the exact original bytes, filename and MIME type; size and SHA-256 are verified. |
| M6 | Preview opens supported image, PDF, text, CSV and Office/OpenDocument formats inside the portal. |
| M7 | Unsupported formats remain downloadable and display an accurate preview-unavailable fallback. |
| M8 | Upload progress, retry after an ambiguous Storage response, and repeated metadata registration are deterministic. |
| M9 | Existing Chatroom media, bucket policies, message records and other application storage policies remain unchanged. |
| M10 | Existing INTRACOM native repository tests, SQL tests, production React bundle build and browser acceptance pass. |

## Scope boundaries

- No new user roles, role assignments, or changes to existing INTRACOM department permissions.
- The new private bucket uses the existing signed INTRACOM session and can_post / can_read rules. These are reused, not redesigned.
- Existing application buckets and Storage policies are not changed.
- No production discussion data is seeded by the migration.
- No training, gradient descent, backpropagation or model-parameter update path is introduced.

## Delivery

Migration version 20261210100000 is registered as a forward migration. The INTRACOM persistence workflow adds PostgreSQL attachment tests, repository unit tests and React bundle assertions. Production activation follows successful qualification and merge.
