# TradeLink Revision 0 for new documents

Starting December 15, 2026 at 11:00 AM Philippine time, newly created TradeLink
documents show Revision 0 on the first successful save. Each subsequently saved
revision increases the shown number by one. Older documents keep their original
revision numbering, including when modified or reprinted later.

The displayed number uses the **original server-recorded document creation
time**, not the viewer's clock, last update, or revision event timestamp.
Immutable snapshots retain the original document creation time too. The policy
applies to the editor, All Documents, revision confirmation, read-only preview,
history, CSV and saved official output. The repository's save-sequence sort
deliberately keeps its original server-paginated key; it is labeled separately
because it orders the underlying save sequence, not the public label.

The revision used by signed requests, conflict detection, review approvals,
history links, attachment bindings and audit lookups remains unchanged.
Internal revision 0 continues to mean an unsaved document, and the backend
keeps its one-based identifier for successfully saved versions. No database
records, roles, permissions, or already exported PDFs are rewritten.

Do not activate this candidate after the cutover without moving the cutoff
forward and requalifying. Confirm both sides of the boundary, first and later
saves, Cancel behavior, legacy history and all six saved official output formats.
