# CP-CRM-FE-MOD-01D — TimeTracker Overview-first React Componentization

**Status: IMPLEMENTED-UNVERIFIED — pending CI, Chromium browser acceptance, merge, and hosted verification**

## Objective

Convert the standard TimeTracker Overview from native HTML string rendering into a React-owned component tree, using the React host and CRM runtime established by CP-CRM-FE-MOD-01C.

This is a focused, screen-by-screen migration. The surrounding TimeTracker shell and every other screen remain on the existing renderer during this checkpoint.

## Implementation

### React component tree

frontend/apps/TimeTracker/ui/TimeTrackerOverview.js owns the Overview presentation through focused components:

- Overview hero and signed-snapshot telemetry
- Search and filter controls
- Attendance KPI metrics and on-time indicator
- Location cards and distribution
- Clock-in distribution and attendance pulse
- Late arrivals and arrival pattern
- Department breakdown
- Employee whereabouts
- Attendance records and export control

The component reuses existing TimeTracker formatting and filtering helpers. Existing CSS class names are retained to preserve the current visual design and responsive rules. The shared late-arrival formatter also now treats the source value as minutes, correcting the existing 30-minute display in both React and native fallback output.

### Host integration

The CRM controller passes the existing verified overview, access, filter state, and current time through syncTimeTrackerReact.

The React host mounts TimeTrackerOverview into the native renderer's dedicated Overview mount point using a React portal. The surrounding TimeTracker application shell, tab navigation, and other screens remain unchanged.

The native renderer keeps its complete Overview markup inside the mount point as a fallback. If the React host or bundle cannot load, the existing native Overview remains visible.

### Interaction compatibility

The component retains the existing delegated interaction contracts:

- tt-refresh
- tt-overview-export
- tt-overview-search
- tt-overview-location
- tt-overview-department
- tt-overview-status
- tt-overview-sort
- .tt-overview-filterable and its established data-tt-* attributes

The existing app controller continues to own filtering, refresh, CSV export, and the Philippine Time ticker. No parallel data-fetching or mutation implementation is introduced.

### Scope boundaries

- No database migrations or RPC changes.
- No new Supabase client or authentication mechanism.
- No changes to existing TimeTracker roles, permissions, or access rules.
- Standalone reference pages and shared OJT views retain their existing rendering path.
- Clock, Log, Employees, Overtime, Reports, Calendar, My Hours, Team, Monitor, and GPS remain unchanged.
- No model training, retraining, gradient descent, backpropagation, or model-parameter update path or dependency is introduced.

## Milestones and acceptance criteria

| Milestone | Acceptance criterion |
| --- | --- |
| M1 — React componentization | Standard Overview is rendered by the TimeTrackerOverview React component tree, not by native Overview markup after successful mount |
| M2 — Data parity | Existing signed Overview projection, metrics, locations, departments, records, names, and Philippine Time presentation are preserved |
| M3 — Interaction parity | Search, location/department/status filters, sorting, refresh, CSV export, and live clock continue through existing CRM event handlers |
| M4 — Safe fallback | Native Overview markup remains available when the React host cannot initialize or update |
| M5 — Responsive acceptance | Chromium browser checks pass at desktop, tablet portrait, tablet landscape, and mobile viewports without page-level horizontal overflow |
| M6 — Regression | Existing TimeTracker, React host, CRM frontend, and API-contract tests pass |
| M7 — Delivery | Required CI passes, pull request is merged to public main, Cloudflare Worker deployment is verified, and the deployed artifact matches the merged commit |

## Verification plan

- node --check for the new component, host, and browser acceptance script.
- Vite production bundle build and bundle-content assertions.
- React server-rendered component tests for semantic markup, retained action identifiers, and escaping.
- Native fallback and host-prop lifecycle tests.
- Chromium browser acceptance for mount, update, search filtering, live clock, delegated actions, responsive dimensions, and disposal.
- Full frontend regression test suite.
- Production deployment and hosted asset verification after merge.

No acceptance result is considered VERIFIED until the corresponding command or browser check has actually completed and its evidence is recorded.
