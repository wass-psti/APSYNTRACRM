# Revision 45 — Board notification options

- Nonselected notification cards and Cancel highlight light gray on hover; selected card stays blue. Save stays disabled until the preference changes and darkens on hover when enabled.
- Board options uses a plain bell for Receive all and Custom, and a diagonally crossed bell for Mute all. The menu reads the currently rendered board's committed preference whenever it opens and after Save. Cancel does not commit changes.
- Existing title-info notification labels and custom icon are preserved. Preferences remain session-local in the existing map (not Supabase persistence).
- Verified 41 existing Node regression tests and module exports/integration markers with the previously installed CRM source. Chromium isolated fixtures (actual board JS/CSS with unrelated avatar/discussion helpers stubbed) passed at 1560x860, 390x780 and 320x500 for hover, cancel, mute, unmute, and selection. Live authenticated CRM not tested.
