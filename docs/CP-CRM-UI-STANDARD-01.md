# CP-CRM-UI-STANDARD-01 — Shared frontend standard

React + TypeScript + Tailwind CSS + shadcn/ui + Lucide are the default for new
and redesigned application UI. Existing certified applications migrate
incrementally. Root AGENTS.md records this repository-wide standard.

## TradeLink visual expansion candidate

- Typed shared Lucide React icon catalog and source-owned shadcn/ui Button
  pattern, using the repository's existing pinned dependencies.
- React host retains the existing signed document renderer and event contracts
  while translating known UI-owned presentation slots into Lucide components.
- All 47 existing TradeLink action identifiers have explicit Lucide mappings.
  Five portal destinations and all six document-module shortcuts use Lucide
  icons; known decorative Unicode glyphs are removed from those UI slots.
- Consistent navigation, document-module cards, editor toolbar, section
  navigation, form cards, line-item controls, totals and approval stages.
- Redesigned All Documents filters, tables and document-detail surfaces;
  Activity timeline and event cards; Analytics KPIs, charts and tables; and
  User Manual hero and search presentation.
- Responsive layouts cover six editor types, module navigation, tables,
  activity, analytics and manual screens. Light/dark theme tokens and reduced
  motion are scoped to the TradeLink React host.
- Prefixed Tailwind v4 compilation remains isolated; no global Preflight.

The change is presentation-only. Preserve signed domain operations, role
assignments, approval policies, validation, document persistence, line IDs,
revision integrity, quotation calculations, PDF generation and lifecycle
behavior. The legacy renderer remains the existing fallback if the React
bundle cannot load.

## Qualification and acceptance

Run the locked dependency build, TypeScript checks, full regression suite,
the six-module editor lifecycle tests, and actual Chromium checks for Lucide
mapping, all 47 action controls, responsive layouts, light/dark appearance,
focus, form-value preservation and event delegation.

Candidate source and disposable Chromium acceptance are not production
certification. Genuine hosted visual and functional acceptance, exact Worker
deployment verification and final milestone closure remain required.

Next: use this shared foundation for the remaining APSYNTRA CRM application
redesigns without forcing unrelated legacy application migrations.

References: https://lucide.dev/guide/react/ ; https://ui.shadcn.com/docs/components/button ;
https://tailwindcss.com/docs/preflight
