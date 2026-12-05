# CP-CRM-BOARD-NAV-01A — Customizable Board Sections and Drag-and-Drop Navigation

## Scope

This is a user-owned navigation preference feature. It does not change board records, board IDs, routes, board lifecycle, membership, or access decisions. The component only reorganizes board links already supplied by the existing signed CRM sidebar.

## Implementation

- Custom sections support create, rename, delete, custom hexadecimal colors, collapse and expand.
- Existing board links can be moved between sections and the ungrouped list, and reordered within a section.
- Sections can be reordered independently of boards.
- Pointer drag handles support mouse, pen and touch. Keyboard alternatives are Alt+Up/Down for ordering and Alt+Shift+Left/Right for moving boards between adjacent groups. Per-board move menus provide a direct touch-friendly alternative.
- Removing a section returns its board IDs to the ungrouped list; no board is deleted or rewritten.
- Preferences are stored in a separate, bounded IndexedDB database, scoped by the signed user and workspace identifiers supplied by the shell. This is local to the browser profile and is not cross-device synchronization.
- Stored preferences never grant access. Only board links supplied by the existing CRM shell are rendered.
- No database migrations, Supabase RPCs, role changes, membership changes, training dependencies or model-parameter updates are introduced.

## Acceptance

1. Create, rename, recolor, collapse and expand sections.
2. Move boards within and between sections and to ungrouped.
3. Reorder boards and sections independently.
4. Delete a section and verify all assigned boards remain available in ungrouped.
5. Reload and reopen the browser profile; verify assignments and order persist.
6. Verify user/workspace preference isolation and bounded IndexedDB storage.
7. Verify desktop and mobile touch interactions, keyboard alternatives, focus visibility, reduced-motion behavior and both light/dark themes.
8. Run existing sidebar, shell navigation, board routing and CRM regression tests.
9. Merge into public main and verify the deployed Cloudflare Worker assets.
