# CP-BOARD-UPDATES-10C.2 — rich file conversations

## Signed Monday.com reference

Private, one-member synthetic QA board (created and deleted during the test, no business records or colleague notifications). A pinned file comment retained bold text, a selected self-mention, an uploaded text file, and an italic reply after reload. Copy link reopened the same asset and comment; the comment was also visible as one update in the item Updates tab and its count. This is evidence for a **single canonical update conversation**, not a second independent comment notification system. The file-comment source menu showed From Computer plus connected cloud sources; no external cloud integration was exercised. The signed reference had only a self-mention, so another person's notification delivery is not claimed as reference-tested.

## Candidate behavior

- One existing Board update record per new annotated file thread, and the existing canonical reply records; the original annotation UUID is the stable pin identity. Existing M10C.1 legacy plain threads and their identities are retained; no retroactive data migration or invented authors/timestamps.
- Reuse the lazy bounded rich editor, signed mention directory, existing private Storage staging and exact attachment registrations. No second upload or duplicated update/feed row. Signed notifications use existing recipient policy. The file-specific projection carries normalized comments, rich content, mention identities, and signed attachments. The canonical item and notification projections carry the exact asset/comment target. Native mention chips use the existing Board mention design, not unsupported reference HTML.
- A signed canonical update link opens the original file preview and focuses the annotation; item Updates also offers an explicit open-annotated-file action. Edits through either view use canonical content; previous M10C.1 stale clients cannot silently edit a linked canonical thread.
- No role, permission or production record changes are included; the candidate SQL stays outside the production migration ledger until its exact signed acceptance succeeds. Existing Board access, archived-item rules, attachment validations and one-write receipts remain in force.

## Acceptance

Typecheck/build, legacy eight responsive file-comment layouts, new rich composer desktop/mobile light/dark layouts, signed disposable PostgreSQL/Storage acceptance (canonical root/reply, same item projection, one request record, byte identity, exact recipient, conflict, denied viewer/foreign scope, no duplicate files), and all existing CI. Validate live after the existing serialized Cloudflare workflow. Do not claim signed acceptance or production release merely from local tests. PDF/video point annotations, file versions, cloud accounts, broad group mentions, edit-time new attachments/recipient changes and conversion of historical legacy file-only threads are not part of this candidate.

## Mobile regression

First signed run passed SQL and desktop, but the 390px attachment download timed out. A crowded eight-thread fixture reproduced the actual layout cause: grid cards were 2px high while their content needed 264px. Make the sidebar the sole scroll container, keep the grid at intrinsic height, and retain actual download-byte assertions at 320/390/1440px in both themes. No backend or access change is needed for this layout fix.
