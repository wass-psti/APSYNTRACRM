# Revision 24 — Discussion composer menus

Based on Revision 23. Replace frontend/board as a complete folder. No new installers or database migrations needed when Revision 23 is already integrated.

- Anchored menus for mentions, local/cloud attachment sources, emoji search/categories/skin tone, format, text and highlight colors, sizes, tables, hyperlinks, alignment, direction, and update scheduling.
- Bold, Italic, Underline and Strikethrough highlight according to the actual editor selection and caret using Chromium's editing command state. Ordered and unordered lists also indicate active state.
- Verified direct board members are taken from the existing authorized board title snapshot. Roles shown are board membership roles, not employee job titles. No workspace directory query or notification is made.
- Local file picker displays file names only; no upload, persistence or file content processing. Cloud providers and team mentions are disabled. Emoji catalog is a curated set, not a complete Unicode picker. Frequently Used is a default set, not measured history.
- Scheduling presets and custom calendar are a draft-only preview in the browser's local time zone. Schedule and Update cannot send anything; the required board-wide backend is not implemented. Drafts are not persisted.
- Existing Activity log and board options remain in place. No changes to production permissions or data.

Verification: 28 targeted Node tests passed, actual ESM export/import and app integration marker checks passed in the supplied CRM source with previous integrations installed. Isolated Chromium fixtures with original CRM stylesheet and sample member data passed at 1560x860 and 390x780: formatting active states, menu visibility and geometry, mention draft insertion, palette tabs and swatches, emoji search/insertion, custom date picker and next-month navigation, disabled Schedule. Not a full authenticated CRM or Supabase test. Not every individual formatting operation was browser tested.
