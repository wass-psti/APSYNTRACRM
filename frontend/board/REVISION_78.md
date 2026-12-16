# Revision 78 — Hide search correction

- Opt out of global search and input enhancement for the custom Hide search field, avoiding duplicate icons and wrappers.
- Preserve the 292 × 32 px desktop search box, regular-weight placeholder, single clear control, and existing focus/hover behavior.
- Ensure hidden column rows and group labels override the earlier important flex/grid declarations, so no-match results contain only the empty message.
- Remove the inherited panel grid gap to match the compact reference layout.
- Existing personal column visibility, guarded reorder actions and unsupported shared-view/subitem limitations are unchanged.
- Verification: 22 targeted Node tests; isolated Chromium with the CRM stylesheets, actual panel renderer, filtering function and enhancer bodies (no full CRM deployment).
