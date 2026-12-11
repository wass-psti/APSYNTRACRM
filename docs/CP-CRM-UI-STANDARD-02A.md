# CP-CRM-UI-STANDARD-02A — Global Search React Presentation

## Objective

Modernize the application-wide Global Search palette using the existing React 19, TypeScript, prefixed Tailwind CSS, shadcn/ui and Lucide foundation. Preserve the current search engine and all existing signed data contracts.

## Scope

- Replace the palette's primary presentation with a reusable React/TypeScript component.
- Use the existing shared Button and AppIcon components.
- Retain the existing board/module ranking, navigation discovery, native application adapters, result limits and debounced signed record search.
- Retain a native DOM fallback if the React bundle or stylesheet cannot load.
- Preserve the existing Meta+K / Control+K shortcut, ArrowUp/ArrowDown selection, Enter activation, Escape dismissal, Tab focus handling and focus restoration.
- Improve responsive, light/dark, reduced-motion, forced-colors and high-contrast presentation.
- Build a self-contained, versioned React bundle and include its JavaScript and stylesheet in the Cloudflare asset archive.

## Explicit non-scope

- No search RPC, API, adapter, database, migration, RLS, permission or authorization changes.
- No new runtime dependency.
- No change to result ranking, query bounds, workspace scoping, deep links or source read states.
- No telemetry, persisted search history, training, retraining, fine-tuning or model-parameter updates.

## Acceptance

| Milestone              | Measurable criterion                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| M1 — React integration | Shared React host mounts the palette and native fallback remains available                 |
| M2 — Search regression | Module, page, board, native-record and board-record result types remain available          |
| M3 — Interaction       | Meta/Control+K, arrows, Enter, Escape, Tab and focus restoration pass                      |
| M4 — Responsive/theme  | 320, 390, 768 and 1440px; light and dark; reduced-motion and contrast checks pass          |
| M5 — Build/package     | Self-contained JS/CSS assets generated, included in Cloudflare archive and parity checked  |
| M6 — Hosted release    | Mainline validation, serialized Worker deployment and exact hosted asset verification pass |

## Verification evidence

The dedicated browser acceptance runs against the actual React host and existing controller with synthetic workspace fixtures. It does not mutate production records or call live application APIs.

[executed on device: Mac (7dc33a38-eaac-402f-bd53-f57d7f7dc385)]