# APSYNTRA application development standard

React + TypeScript + Tailwind CSS + shadcn/ui + Lucide are the default frontend
stack for all new applications and material UI redesigns in this repository.

- Use typed, readable React components, shared semantic theme tokens, and
  source-owned shadcn/ui components in frontend/react/ui.
- Use named lucide-react imports for new React UI. Use the existing pinned
  frontend/lucide-icons.js registry in legacy UI until migrated. Do not use
  emoji, Unicode action glyphs, icon fonts or ad hoc paths as icon substitutes.
- Keep Tailwind utilities prefixed and omit global Preflight during incremental
  migrations. Never reset or restyle unrelated applications.
- Preserve signed routes, data contracts, native form behavior, approval and
  authorization semantics, keyboard access, responsive layouts and dark mode.
- Prefer incremental migration to wholesale rewrites; don't replace working
  domain logic or backend services just to change UI.
- Pin dependencies; use the existing build and deployment pipeline.
- A React wrapper or successful build is not a certified redesign. Require
  observable rendered changes, actual browser workflow checks and hosted
  visual acceptance. Preserve existing genuine data in all tests.

See docs/CP-CRM-UI-STANDARD-01.md.
