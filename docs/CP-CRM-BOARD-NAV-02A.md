# CP-CRM-BOARD-NAV-02A — Recursive Parent–Child Sidebar Hierarchy

## Objective

Extend the existing user/workspace-scoped board navigation preferences from flat sections to a recursive hierarchy. Existing CRM board records, routes, lifecycle, membership, and application navigation remain unchanged.

## Model

Navigation preference model version 2 stores:

- `nodes`: ordered root-level section nodes.
- Section nodes: `type`, stable `id`, `name`, `color`, `collapsed`, and ordered `children`. The selected custom color is rendered through validated SVG presentation attributes; no runtime CSSOM or inline style injection is used.
- Board leaves: `type: "board"` and the existing `boardId`.
- `ungroupedOrder`: ordered board IDs that are not assigned to a section.

A section's ordered children can contain both child sections and board leaves. Board IDs remain the only identifiers used to resolve existing board links.

The current IndexedDB database, object store, user/workspace key, record envelope, and expiry behavior remain in place. The stored navigation payload advances to version 2. The reader accepts valid version 1 records, converts their flat sections to section nodes with board leaves, returns the migrated model, and queues an in-place write. The previous record remains present unless the replacement transaction commits.

Limits remain bounded at 40 total sections, 40 nesting levels, and 500 boards. The preference payload ceiling increases to 64 KiB to accommodate explicit board leaf nodes without changing the board limit.

## Operations

- Create root and child sections.
- Rename, recolor, collapse, and expand sections at any level.
- Move boards to any section or Ungrouped.
- Move sections to another parent or to the root.
- Reorder mixed board/section siblings.
- Delete a nested section by promoting its children into its parent in their original order.
- Delete a root section by promoting child sections to the root and returning direct board leaves to Ungrouped.
- Prevent a section from being moved into itself or any descendant.
- Use hierarchical board destination paths and section parent menus as alternatives to drag-and-drop.

Drag-and-drop supports before, inside, and after positioning. Boards remain leaves; a board does not become a parent container.

## Navigation integration

The renderer recursively builds the existing sidebar board links. Search keeps matching descendants and their ancestor sections visible without changing saved collapse preferences. When the active board changes, its ancestor path is temporarily expanded. Manual collapse remains possible and does not rewrite unrelated child collapse preferences.

The existing board URLs and link nodes are reused. No board records, routes, lifecycle state, membership, roles, or authorization rules are changed.

## Persistence and delivery

Preferences remain local to the browser profile and scoped to the signed-in user/workspace. Refresh and browser restart are supported in the same browser profile; this implementation does not claim cross-device synchronization.

The CSS source is included in the deterministic Priority 5 style manifest and generated bundle. Cache-busting versions are updated for the navigation module and CSS bundle.

## Verification

The dedicated unit suite covers:

- Version 1 migration and version 2 validation.
- Recursive create/update and mixed child ordering.
- Board and parent movement across levels.
- Before/inside/after operations and cycle prevention.
- Nested and root deletion preservation.
- Keyboard sibling ordering.
- Bounds, duplicate prevention, and local preference behavior.
- No server calls or model-training execution paths.

The Chromium acceptance fixture covers:

- Real IndexedDB version 1 migration.
- Recursive parent and child creation.
- Board moves and nested parent reparenting.
- Desktop drag before/inside/after.
- Nested deletion and root deletion promotion.
- Search, active path, keyboard, light/dark, and mobile touch.
- Refresh, browser restart, unchanged routes, and user/workspace isolation.

The existing selective preference workflow and Priority 5 CSS delivery workflow run on the pull request. Main-branch frontend validation and Cloudflare production delivery remain the production release gates.

## Scope exclusions

No database migrations, Supabase RPCs, role changes, permission changes, membership changes, authorization redesign, new runtime dependencies, or model-training processes are introduced.
