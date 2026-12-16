# Revision 101 — Board creator profile and schedule preview
Apply over Revision 100. Click Board title > Board info > Created by (avatar and date).

- Reuses signed board membership and actor/workspace/board scope; checks board view permission before opening. Uses current signed self avatar, otherwise verified member avatar. Only self email and department are read from the signed account profile.
- Profile modal includes Personal info, Schedule, year navigation, native date pickers and Add PTO preview for self. Unknown data is explicitly unavailable. Team membership, job title, phone/location, birthday, work anniversary, working days, weekly capacity and PTO history have no verified source wired to this surface. Explore teams and PTO submission disabled; other members' PTO cannot be prepared. No leave or attendance records are created.
- Browser native date picker appearance and tooltip timing depend on the OS/browser. No new dependency, database migration, or CSP change.
- App.js is replaced; reconcile any independent local edits first.

Validation: 28 targeted Node tests passed (creator-profile, board-title-info, board-invite-header); syntax checks; isolated Chromium fixture (actual panel markup/styles/controller, fictional profile) verified tabs, year navigation, date validation, disabled save, Cancel, Escape and mobile viewport width. Full live CRM, Supabase image loading, and application build not tested.
