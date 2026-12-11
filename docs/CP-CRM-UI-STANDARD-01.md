# CP-CRM-UI-STANDARD-01 — Shared frontend standard

React + TypeScript + Tailwind CSS + shadcn/ui + Lucide are the default for new
and redesigned application UI. Existing certified applications migrate
incrementally. Root AGENTS.md records this repository-wide standard.

## First TradeLink pilot
- Typed shared Lucide React icon and source-owned shadcn Button pattern.
- Prefixed Tailwind v4 compilation in the existing isolated TradeLink build;
  no global Preflight.
- Left-aligned header, navigation and document-type icons, toolbar and item
  action icons, improved card hierarchy and native accessible controls.
- Translate known UI-owned legacy slots inside the existing React host.
  Keep domain logic, signed actions, form values, revisions and PDFs intact.
  Legacy fallback and native insertions remain transitional. This pilot
  does not certify the full application redesign.

## Qualification
Run locked dependency build, TypeScript, actual Chromium mounted icon/label
and event delegation checks, existing six-module editor lifecycle tests,
responsive and dark tests, full regressions and the existing release gates.
Obtain genuine hosted visual/functional acceptance before closure.

Next: replace remaining legacy paths, redesign All Documents, Activity,
Analytics, User Manual, and incrementally adopt shared components in other
applications.

References: https://lucide.dev/guide/react/ ; https://ui.shadcn.com/docs/components/button ;
https://tailwindcss.com/docs/preflight
