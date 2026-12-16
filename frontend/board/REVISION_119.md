# Revision 119 — Column description typing recovery

Apply over Revision 118. The textarea was initially disabled and was only enabled after a successful signed description read. Any read failure left it disabled indefinitely. The actual reason for a failed live read (missing RPC, network, stale revision, permission) requires live diagnostics.

- Focus the editable textarea immediately on open. Keep Save disabled until the signed read succeeds and permission remains valid.
- Preserve edits made before a delayed read finishes; load existing saved text only if no edits were made.
- Preserve the load error while typing an unsaved draft. Close/reopen to retry; no local persistence or queued writes.
- Defer ordinary same-board content replacement while the popup is open, with an authorization check; full renders/navigation may still discard drafts.
- Existing signed save and revision validation remain unchanged. Revision 117 and 118 database migrations still require staging validation and installation for complete functionality.

Validation: 183/183 board acceptance tests including module linking; JavaScript syntax checks; isolated Chromium with actual controller/CSS and mocked server callbacks (immediate typing, delayed/failed read, blocked submit, existing text/clear, permission loss). No live authenticated database or complete production browser integration tested.

Optional browser test: `python scripts/board-description-revision119-browser.py` (requires Python Playwright and Chromium at /usr/bin/chromium, test environment only).
