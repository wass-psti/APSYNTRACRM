# CP-BOARD-UPDATES-06B — Inline image placement

The signed Monday.com reference was inspected without posting or uploading to operational items: the main composer, reply composer, attachment picker, rich-text controls and file sources were observed. Image placement, drag and resize behavior is also described by its published rich-text help. This milestone applies to newly composed updates and replies and repositioning/resizing existing inline images in editable root updates.

- Inline image nodes contain only the immutable attachment file key, 25–100% width and alt text. Their order in the rich-text document is the saved layout; a deterministic `[Image]` plain-text fallback preserves older clients.
- Toolbar, paste and drop insert the image at the current text position; the drag grip, resize handle and accessible resize/reposition controls edit the draft independently of its upload. Repositioning preserves a complete Unicode code point.
- Private Storage uses existing signed attachment staging, hash verification, registration, replay and download contracts. No image data or public URL is stored in rich JSON; a temporary object URL renders verified image bytes.
- Deferred constraints require each inline key to name exactly one existing or atomically registered image attachment of the same message. Duplicate/cross-message references are rejected. No new grants or operational records are needed. Scheduled media remains outside this milestone; normal scheduled text is unchanged.
- Signed disposable acceptance: root/reply exact bytes, idempotent receipt, one attachment row, read-only viewer, invalid foreign references, responsive desktop/mobile light/dark, reopen and saved layout. Production activation is conditional on all required CI and hosted checks.

## Activation evidence

The candidate head `36a9c154cc49f0e62a413bb43febbe4489b10dfe` cleared 59 of 59 workflows. The signed disposable Board run `51527201168` verified uploaded/downloaded byte equality, idempotent root/reply receipts, one attachment row per file, cross-message reference rejection, unchanged viewer access and persisted resized/repositioned images after reopening in all four signed desktop/mobile light/dark combinations. Migration `20261224063935` was applied exactly once to production. Existing update, reply, file, membership and scheduled-job hashes remained identical; the three inline validators were installed without changing existing access rules. Final release acceptance remains required.
