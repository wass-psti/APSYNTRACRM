# CP-CRM-FE-MOD-01D — Overview-first React Componentization

## Objective

Migrate the TimeTracker Overview screen to actual React components while preserving the existing CRM shell, signed snapshot projection, attendance calculations, user interactions, and native fallback for screens not yet migrated.

## Implementation

- Added a structured Overview screen model to the existing React host contract.
- The model is derived from the already-loaded `timeTrackerDisplaySnapshot()`; it introduces no additional RPC calls or data source.
- Added `TimeTrackerOverviewScreen` and focused components for the command Overview and reference Overview.
- Reproduced the current TimeTracker page banner in React, reusing the existing static waves and Overview SVG assets and the shared banner CSS.
- Preserved the existing navigation, refresh, CSV export, filter, sort, PHT clock, Pixi backdrop, and avatar hydration contracts.
- Restored the documented static TimeTracker banner artwork for all 12 sections plus the shared waves asset; tracked runtime assets are included by the existing Cloudflare packager.
- Search and filter controls are React-controlled in both command and reference shells; command employee whereabouts follows the active filters.
- Standalone TimeTracker search is no longer gated by the board-only route condition; native fallback search remains supported.
- Preserved the native HTML renderer as a fallback when the React host is unavailable and for TimeTracker screens not yet migrated.
- Updated the host to propagate structured screen props on both initial mount and in-place updates.
- Added React-rendered markup tests and a Chromium acceptance script for desktop, tablet portrait, tablet landscape, and mobile.

## Scope boundaries

- No database migrations, RPC additions, backend changes, or new dependencies.
- No authentication, role, authorization, or access-policy changes.
- Existing navigation visibility is projected using the same eligibility decisions as the native renderer.
- No gradient descent, backpropagation, model training, retraining, fine-tuning, or model-parameter update paths are introduced.

## Milestones and acceptance

| Milestone | Deliverable | Acceptance |
|---|---|---|
| M1 | Overview model bridge | Existing signed snapshot reaches React without additional RPC calls |
| M2 | React Overview shell | Both command and reference Overview render as React components; native markup is not used on the normal Overview path |
| M3 | Analytics components | Existing KPIs, hourly distribution, attendance pulse, late arrivals, arrival pattern, departments, locations, and employee whereabouts are preserved |
| M4 | Interactive components | Search, location/department/status filters, sorting, refresh, and CSV export retain their existing CRM event contracts |
| M5 | Compatibility | Clock and unmigrated TimeTracker screens retain the existing native fallback |
| M6 | Quality verification | Existing regressions, React component tests, bundle checks, and four-viewport browser acceptance pass |
| M7 | Production release | Changes merge to public `main`; the main-branch workflow deploys and verifies the exact Cloudflare Worker revision |

## Validation status

Implementation is committed to the CP-CRM-FE-MOD-01D validation branch. Final CI, merge, and hosted production verification are pending. This document will be updated with exact commit and workflow evidence after those gates complete.

## Next progression

After CP-CRM-FE-MOD-01D is verified, proceed to **CP-CRM-FE-MOD-01E — Remaining TimeTracker React Integration and UI Parity**. Migrate the remaining screens incrementally while retaining the existing native fallback until each screen passes its own regression and browser acceptance.
