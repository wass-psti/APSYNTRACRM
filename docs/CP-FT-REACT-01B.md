# CP-FT-REACT-01B — Native React Dashboard and Analytics

## Objective

Complete the FuelTrack+ Dashboard and Analytics frontend migration using the existing React/Vite host, while retaining the existing signed CRM runtime, data contracts, routes, delegated actions, and legacy compatibility renderer for sections not yet migrated.

## Scope

- Render Dashboard and Analytics through typed React components.
- Preserve separate signed-RPC and board-only projections; never substitute board records for signed transaction analytics.
- Preserve the five Analytics categories: Fuel Price, Efficiency, Frequency, Requestors, and Odometer.
- Preserve canonical analytics route filters and the existing CSV export action.
- Keep All Requests, New Fuel Request, Approvals, LightFuels, and Activity on the compatibility renderer until their own migration milestones.
- Correct the React mount contract so workspace identity remains owned by the host lifecycle and is not passed as a component option.
- Correct stale cache-version assertions and update the React host cache version.

## Data and compatibility decisions

- Signed Dashboard and Analytics consume only the existing verified workspace-scoped snapshot and analytics projection.
- Board-only Dashboard and Analytics continue to use the existing board model and its explicit unavailable states.
- Missing cost, vehicle, requestor, efficiency, and odometer fields remain unavailable; no values are inferred from screenshots or titles.
- The existing CSV export and refresh actions remain delegated to the CRM runtime.
- No database migration, schema change, new permission, role, client, or dependency is introduced.
- The inference-only architecture remains unchanged. No model training or parameter-update process is added.

## Acceptance criteria

1. FuelTrackApp renders Dashboard and Analytics with native React components and no HTML injection inside either component.
2. Signed and board-only modes render their own models and preserve unavailable states.
3. The five Analytics categories remain present; Service and Receipts remain excluded.
4. Analytics filters use canonical FuelTrack analytics routes with view, range, and metric segments.
5. CSV export retains the existing delegated export action.
6. React mount options contain the signed auth object, user ID, and screen only; workspace ID remains part of the host lifecycle identity.
7. The generated React host builds as a single self-contained bundle.
8. Unit and integration tests pass, including the previously failing workspace-option and stale cache-version assertions.
9. Chromium acceptance passes for signed and board-only Dashboard and Analytics at 1440, 768, 390, and 360 pixels without horizontal page overflow.
10. Production asset packaging includes the generated FuelTrack React bundle and stylesheet.

## Out of scope

- Backend/RPC changes, database migrations, transaction lifecycle changes, new security or authorization policy, and migration of the other five sections.
