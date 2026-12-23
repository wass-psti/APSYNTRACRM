# R143E5 — Local-to-production ordinary Board frontend parity

Source reference: team-provided APSYNTRACRM-main(6).zip, ordinary Board page
shown on December 20, 2026. Reconciled onto the actual merged R143E4C mainline
rather than replacing the working tree. No native application, user permissions,
SQL migration, production data, or R143E4C recovery mutation was modified.

## Source reconciliation

| Local reference | Candidate |
| --- | --- |
| Configured status colors | Restore the archived finite paint mapping and exact status label IDs; empty/default cells are blank gray, retained old colors map to the local palette. |
| Group accent | Use signed group accent_color in header/grid/collapse, with deterministic tone fallback; unsupported palette hex values have the existing safe fallback. |
| New item | Restored split button with existing guarded new-group/import actions; projection disables creation. |
| Toolbar | Person, Filter, Sort, Hide, Group by icons, compact search and view options using existing query and preference handlers. |
| Item details | Comment bubble icon retains exact item detail action/ID. |
| Header | Current signed user's activity-log initials; discussion symbol is explicitly disabled because the ZIP's discussion is an unconnected preview, not a signed shared messaging service. No fabricated notification dot. |
| Group heading | Cleaner spacing, chevron and hover-only count/menu for desktop; incomplete page counts stay visible and touch/keyboard retain access. |

This reconciles the visible discrepancy reported by the user. It is not a blind
import of the archived UI or certification of every local interaction. Group
appearance editing, the archive's advanced status picker, board discussion
publishing, subitem-specific menus, complete toolbar parity and other archived
backend-dependent operations remain separately qualified. Keep original signed
writes and rollback/restore services. No production migration is necessary.

## Acceptance

- Local unit, migration manifest and production build checks.
- Synthetic Chromium checks at 1440, 949, 390 and 320 px in both themes:
  exact CSS status paint, saved group border, responsive overflow, split menu,
  keyboard title and row identity, theme removal. CI uploads fixture screenshots.
- Signed disposable Board page: owner/viewer color and split menu visibility,
  query/focus behavior, recovery, item/file preservation. No live company data.
- Reviewer compares the generated fixture evidence with the supplied local
  reference. Exact live-board visual acceptance requires the same board,
  theme, settings and viewport on a deployed candidate; do not certify the
  production UI from green unit tests alone.
