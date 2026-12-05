# CP-CRM-ICON-01A — Shared Lucide registry foundation

Baseline: ef16f5986028e0dca7f3298d7027837236f54d3d. PR #1106 and corrective PR #1107 are already merged. This increment extracts the existing 30 pinned Lucide 0.456.0 shapes into a shared local registry; Order Intake preserves exact SVG inner markup, classes, attributes, sizing and actions. Four compatible global action-menu icons share these definitions (x, users, columns-3 and check-square/square-check). Existing menu-specific filled ellipses, pencil and other variants remain unchanged until visually validated. No dependencies, CSS, routing, backend, permissions, training or database changes.

The static asset smoke list includes the new module and its Order Intake adapter. Focused tests cover registry consumers, preserved renderer attributes, unknown names and independent node copies. The complete frontend validation and hosted acceptance remain separate gates. Mobile classic-script icons, INTRACOM React definitions and other app surfaces are not certified by this increment.

Next: inspect and migrate remaining UI-specific glyphs to canonical names, preserving intentional visual variants, then run desktop/mobile and light/dark browser acceptance on each affected application and verify hosted asset fingerprints.
