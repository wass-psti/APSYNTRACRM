# CP-CRM-UI-STANDARD-02B — Discoverable Global Search Entry Point

## Objective

Make the existing CRM-wide search discoverable from the shared application topbar and align its fallback palette with the React presentation theme.

## Scope

- Replace the hidden empty search button with a visible Lucide search action, concise label and platform-specific keyboard hint.
- Keep the existing data-global-search-open contract and Meta+K / Control+K shortcut.
- Use an icon-only compact control at narrower widths.
- Define shared light/dark theme tokens consumed by both the native fallback and React palette.
- Preserve the existing topbar, session indicator, synchronization action and account menu.

## Non-scope

No changes to search adapters, search queries, navigation, authentication, workspace scope, database, RLS or permissions. No new dependency or persisted user data.

## Acceptance

| Milestone | Measurable criterion |
|---|---|
| M1 — Discoverability | Search button visible in signed-in desktop shell |
| M2 — Accessibility | Accessible name, expanded state and keyboard shortcut hint retained |
| M3 — Responsive | Label and shortcut collapse to a compact icon control below 900px |
| M4 — Theme | Light and dark palette tokens apply to both fallback and React dialog |
| M5 — Regression | Existing topbar session, sync and account controls remain unchanged |
