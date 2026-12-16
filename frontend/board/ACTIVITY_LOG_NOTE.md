# Activity log revision note

This board folder restyles the board Activity log so it matches the supplied monday.com layout more closely.

Important limitation:
- The drawer shell heading, close button markup, and some click handlers are created from `frontend/app.js` in the main APSYNTRA CRM project.
- This board-only drop-in updates the inner layout and applies stronger backdrop blur from within board CSS, but exact 1:1 behavior for every activity-log control may still require the shared frontend shell outside `frontend/board`.

What this board-only revision changes:
- monday-style tabs row
- monday-style filter/search/person toolbar
- improved event row layout
- truncation with native hover titles
- stronger modal backdrop blur and board background de-emphasis
