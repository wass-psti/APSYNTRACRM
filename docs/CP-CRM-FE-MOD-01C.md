# CP-CRM-FE-MOD-01C — TimeTracker React Integration

**Status:** Implementation candidate  
**Target:** First application-level React integration  
**Branch:** `cp-crm-fe-mod-01c-timetracker-react`

## Objective

Introduce the completed CP-CRM-FE-MOD-01B React platform into TimeTracker Attendance through a bounded React-owned application host. Preserve the existing CRM controller, authenticated runtime instances, TimeTrackerNativeClient, attendance records, PostgreSQL RPC contracts, routes, and event delegation.

This is a progressive migration boundary. Existing TimeTracker screen markup remains rendered by the established native renderer during this phase; the React host owns its mount, update, and disposal lifecycle. Subsequent screen-level component migrations must be separately tested against the existing TimeTracker regression suite.

## Architecture decision

- Reuse the existing `AuthClient` and `DomainApi` instances supplied by `frontend/app.js`.
- Build the React runtime through `createCrmRuntime` and `CrmRuntimeProvider`.
- Keep the existing TimeTracker controller and `renderTimeTrackerNative` output authoritative.
- Render the existing generated view inside a React-owned host surface. Use a synchronous React commit so existing shell queries, focus restoration, and sidebar navigation remain deterministic. Existing delegated CRM events continue to receive clicks, form submissions, changes, and keyboard interactions.
- Dispose the React root on route, identity, or workspace lifecycle changes; update the existing root for same-container refreshes.
- Bundle React and ReactDOM into a self-contained Vite library output and package its JavaScript and CSS with the Cloudflare runtime.
- Do not create another Supabase client, session, API transport, database migration, role, membership, or permission rule.

## Implementation scope

1. React application component and mount entry.
2. CRM runtime provider integration.
3. Reusable host synchronization with bounded stale-mount handling.
4. TimeTracker route mount point and shell lifecycle integration.
5. Deterministic Vite production bundle and Cloudflare packaging.
6. Host lifecycle, runtime identity, and regression tests.
7. CI verification and production deployment through the existing Cloudflare pipeline.

## Acceptance criteria

| Milestone | Measurable criterion |
| --- | --- |
| M1 — React host | TimeTracker mounts through the shared React host adapter |
| M2 — CRM runtime | The exact existing AuthClient and DomainApi objects are reused |
| M3 — Workflow continuity | Existing clock, GPS, attendance, overtime, leave, employee, and reporting handlers remain unchanged and delegated |
| M4 — Navigation | Existing CRM hash routes and TimeTracker tabs remain unchanged |
| M5 — Responsive UI | Existing desktop, tablet, and mobile layout rules remain authoritative |
| M6 — Themes | Existing light and dark theme rules remain authoritative |
| M7 — Lifecycle | Same-route updates reuse the root; route, identity, and workspace changes dispose it; stale imports cannot mount into a newer route |
| M8 — Regression | New host tests and the full existing TimeTracker/frontend regression suite pass |
| M9 — Delivery | Generated assets are included in the Cloudflare package and hosted fingerprints match the deployed main revision |

## Explicit exclusions

- No attendance or overtime business-rule rewrite.
- No authentication, role, permission, RLS, or authorization expansion.
- No database schema or RPC changes.
- No wholesale rewrite of the 1 MB CRM application controller.
- No local setup requirement.
- No model training, gradient descent, backpropagation, fine-tuning, or model-parameter updates.

## Progressive migration boundary

The first React release establishes the real application host and runtime bridge while preserving all existing TimeTracker screen behavior. It does not claim that every TimeTracker screen has already been rewritten as native React components. Component-by-component screen migration remains a separate follow-on scope after this host is accepted.
