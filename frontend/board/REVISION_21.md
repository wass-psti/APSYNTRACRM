# Revision 21 — Activity log toolbar and person picker
Based on the complete Revision 20 ZIP. Updates only activity-ui.js, monday-board.css and activity-log-revision.test.mjs, plus this note.

- Compact filled refresh arrows and outlined spreadsheet/Excel icon.
- All custom activity tooltip pointers align to the trigger center whenever viewport constraints permit; the tooltip box itself may shift to stay visible.
- Avatar-only Person picker, 24px avatars, circled question-mark help icon with a custom arrowed tooltip. Select an actor again to clear the filter. The help wording refers to recorded activity actors, not item assignees, consistent with the existing audit filter.
- Existing signed audit authorization and data sources unchanged. No migration or new dependency.

Verification: 21 targeted Node tests passed; actual module imports and integration markers verified against the supplied CRM source with all three existing integration scripts. Chromium isolated fixture with original bundled CRM CSS passed at 1560x860 and 390x780 for Excel pointer alignment (0px measured deviation), avatar-only picker, help tooltip and filter selection/clear. Live authenticated testing and exact pixel parity with monday.com not verified.
