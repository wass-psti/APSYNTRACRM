# CP-INTRACOM-UI-01 — React Integration and Shared Component Foundation

## Objective

Introduce React as an isolated presentation layer for INTRACOM while preserving the existing Vanilla JavaScript CRM shell, Vite build, route, legacy renderers, native repository and six existing RPC contracts.

## Implemented architecture

- React 19.3.1 and ReactDOM 19.3.1 are runtime dependencies.
- Vite remains the existing build system; no React-specific Vite plugin is added.
- React is dynamically imported only when INTRACOM mounts.
- The React host owns the INTRACOM module root and its disposal lifecycle.
- The existing demo renderer remains the demo data source.
- The existing native renderer remains the native data source.
- Both renderers mount into a dedicated React-owned legacy mount node.
- The legacy renderer's own mount and dispose contract remains unchanged.
- Native mode remains disabled by the existing feature flag.

## Shared component foundation

The initial component library provides:

- Button with primary, secondary, ghost and danger variants.
- Badge and status badge.
- Surface card.
- Page header.
- Section navigation.
- Empty state.
- Loading state.
- Error state.
- Form field.

The library uses scoped CSS and design tokens mapped to the existing CRM theme variables.

## Theme and responsive behavior

- Reads the existing html[data-aps-monday-theme] theme attribute.
- Supports light and dark token sets.
- Uses balanced spacing and restrained motion.
- Includes keyboard focus states.
- Respects prefers-reduced-motion.
- Uses responsive component layout and mobile-friendly touch targets.
- Does not modify global CRM styles.

## Dependency changes

Added exact runtime dependencies:

- react 19.3.1
- react-dom 19.3.1
- scheduler 0.28.0 (ReactDOM dependency)

No React Vite plugin, router, CSS framework, charting package, machine-learning package or model-training dependency is added.

## Preserved boundaries

- No Supabase migrations.
- No RPC name, argument or response changes.
- No permission or role changes.
- No native activation.
- No production data writes.
- No changes to unrelated applications.
- No repository visibility change.
- No model training, gradient descent, backpropagation or parameter-update execution path.

## Verification

The focused unit tests cover host mounting, native readiness, session continuity, account replacement, disposal and mount failure.

The browser acceptance fixture covers demo and native mount modes using synthetic fixtures, shared component rendering, keyboard interaction, theme switching, reduced motion, mobile overflow and disposal.

The shared frontend validation workflow and the existing INTRACOM disposable persistence workflow are enabled for the candidate branch.

## Scope boundary

This milestone establishes the integration and component foundation. Existing discussion screens remain on their current renderers until subsequent UI migration milestones adopt the shared React components.
