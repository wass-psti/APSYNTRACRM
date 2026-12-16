# Revision 32 — Board Discussion refinement

Based on Revision 31. Changes are limited to `presentation/board-discussion.js` and `presentation/monday-board.css`.

- Edit update opens a rich-text editor inside the existing discussion card. Save commits the local edit, Cancel discards it, and the original new-update draft is restored intact. One inline edit is allowed at a time; other composers and card actions are temporarily inactive to avoid losing drafts.
- Attachment menu uses monochrome vector approximations of the provider marks, compact rows, no separators, and a selected paperclip trigger. Unconnected cloud providers remain disabled, with the existing explanatory note.
- Open month/year triggers darken on hover. Schedule and Save darken to #005cb9; Cancel highlights gray.
- Existing calendar date validation and two-month scheduling limit are unchanged.

Validation: 36 existing Node regression tests passed using the supplied CRM source; module exports and integration markers verified. Chromium fixture with bundled CRM and board CSS passed at 1560x860, 390x780 and 320x500 for inline editing, formatting, save/cancel, draft preservation, attachment menu and month/year/Schedule hover checks. The fixture uses fallback avatar dependencies; authenticated production behavior was not tested.

Backend limitations unchanged: previews only, no publishing, cloud upload or scheduled delivery. No migration or additional dependency.
