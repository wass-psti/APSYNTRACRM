# CP-CRM-FE-MOD-01D — TimeTracker React Overview Migration

## Objective

Move the TimeTracker Overview presentation from native HTML-string rendering to structured React components while preserving the existing signed attendance snapshot, controller contracts, visual data, and native fallback for screens that have not been migrated.

This phase is presentation-only. It introduces no database migration, new RPC, new authorization rule, or alternate authentication/session path.

## Implementation

### Structured model bridge

- The application reuses `timeTrackerDisplaySnapshot()`, which returns the current signed attendance snapshot (or the existing OJT projection).
- The bridge passes the existing Overview projection, access context, snapshot, filters, navigation state, and current time to the React host as a structured `screen` object.
- The Overview path is selected only when the snapshot is `VERIFIED_READ` and includes an Overview projection.
- No additional RPC or network read is introduced by the React model bridge.

### React Overview

`frontend/apps/TimeTracker/ui/components/TimeTrackerOverview.js` contains the componentized command and reference Overview presentations.

The command Overview retains the current KPI strip, location distribution, hourly arrivals, attendance pulse, late-arrival list, arrival pattern, department breakdown, employee whereabouts, and attendance records.

The reference Overview retains the weekly credited-hours chart, attendance distribution, employee summary, attention items, searchable/filterable attendance records, hourly arrivals, and active-location breakdown.

Both paths retain the existing data-action attributes, tab targets, filter element IDs, table classes, and live-clock target used by the CRM controller. The existing CSV export and refresh controller remain the action owners.

The React shell also retains the existing CP-TT-BANNER-01 page banner contract, including the shared Overview title/subtitle structure and the tracked static waves/Overview SVG assets. It does not create a separate banner design or asset pipeline.

### Compatibility boundary

- Only the Overview screen is rendered by the new React component tree.
- Clock, Employees, Log, OT, Leave Manager, Reports, Calendar, My Hours, Team, Monitor, and GPS remain on the existing native renderer until separately migrated.
- The React host's existing native-markup fallback remains available for those unmigrated screens.
- The shared CRM session, signed attendance reads, role projection, navigation state, and existing controller event delegation are unchanged.

## Verification

| Area | Evidence |
| --- | --- |
| Structured bridge | React host receives a typed Overview screen object; no Overview-specific RPC added |
| Component rendering | React server-render tests cover command and reference Overview structure |
| Data integrity | Tests verify displayed KPIs, employee rows, PHT date/time, and omission of GPS/private metadata |
| Interaction | Browser acceptance covers search, location filtering, sorting, export/refresh action delegation, and React in-place screen updates |
| Responsive layout | Chromium acceptance covers 1440×900, 834×1112, 1024×768, and 390×844 |
| Compatibility | Native fallback and React host disposal/update lifecycle are covered by host tests |
| Quality | Node syntax checks, ESLint, Prettier, existing frontend tests, and the Cloudflare Worker preview workflow |

## Non-goals and constraints

- No new RPC, schema, migration, backend endpoint, authentication provider, role, or permission restriction.
- No changes to the existing TimeTracker Clock submission or attendance projection logic.
- No gradient descent, backpropagation, model training, retraining, fine-tuning, or model-parameter update path. The application remains inference-only.
- Repository visibility remains public.

## Acceptance disposition

This document describes the implementation scope and required evidence. Mark each milestone complete only after the corresponding workflow and browser results pass on the exact revision. Production release is not complete until the validated revision is merged to public `main` and the Cloudflare Worker serves that exact revision.
