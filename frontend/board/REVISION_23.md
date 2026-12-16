# Revision 23 — Board Discussion

Based on Revision 22. Replace the entire `frontend/board` folder. Run `node frontend/board/verify-board-installation.mjs` from the project root. Existing board options integration is reused; no new app.js installer or database migration.

Discussion is available through Board options. A native modal dialog displays a 700px right-side panel, board title, collapsed/expanded draft editor, formatting toolbar, emoji picker, hover highlights, centered arrowed tooltips and an illustrated unavailable-history state. Draft formatting uses browser editing commands; the draft stays only in the open dialog. Closing a nonempty draft asks for confirmation. No Give feedback or AI pencil control.

The supplied schema exposes item-specific updates rather than board-wide discussions. Publishing, file upload, mention notifications and email ingestion remain disabled. The panel explicitly explains that history is unavailable and drafts are not posted or saved. No fabricated activity or local posts, no changes to authentication or authorization.

Verification: 27 targeted Node tests passed; existing installation verifier passed in the extracted CRM project with existing integration markers. Chromium fixtures at 1560 and 390px verified menu launch, width, editor expansion, bold, emoji insertion, hover tooltip, disabled backend controls, and closing. Live authenticated CRM testing was not performed. Other formatting commands were implemented but not individually browser-tested.
