# CP-FT-REACT-01B — Native React Dashboard and Analytics

## Objective

Move the FuelTrack+ Dashboard and Analytics page bodies from the legacy HTML renderer into typed React components while preserving existing board projections, signed backend contracts, hash routes, export handlers, and all other operational sections.

## Scope delivered

- Add a native React Dashboard for the board-only fallback and verified signed workspace data.
- Add a native React Analytics experience for board-only and verified signed analytics projections.
- Keep the existing five analytics categories: Fuel Price, Efficiency, Frequency, Requestors, and Odometer. Service and Receipts remain excluded.
- Expose typed dashboard and analytics view models from the existing FuelTrack application projection.
- Extract the signed analytics projection into a reusable, testable model without changing the signed RPC contract.
- Preserve existing date-range and metric selection through the existing canonical analytics route.
- Preserve the delegated CSV export and refresh actions.
- Retain honest unavailable-data states when financial, vehicle, odometer, requestor, or signed analytics data is not present.
- Keep the other five sections on their existing compatibility renderer.

## Explicitly unchanged

- No database migrations, tables, RPCs, grants, storage objects, or production data changes.
- No changes to request submission, approval, refueling, receipt, activity, or lifecycle operations.
- No additional authentication provider, role, permission, or authorization rule.
- No new package dependency.
- No fabricated financial values, vehicle rankings, requestor rankings, or odometer readings.
- No change to the existing signed CRM runtime or workspace ownership.
- No gradient descent, backpropagation, training, retraining, fine-tuning, or model parameter updates.

## Acceptance criteria

| ID | Measurable outcome |
|---|---|
| M1 | Board-only Dashboard renders through React and retains current board-derived counts, complete-volume rules, status distribution, and recent records. |
| M2 | Signed Dashboard renders through React and retains the verified summary, completion rate, status pipeline, and recent signed requests. |
| M3 | Board-only Analytics renders through React and preserves date ranges, five analytics categories, and truthful unavailable-data states. |
| M4 | Signed Analytics renders through React and preserves signed daily totals, Manila-local date windows, effective-cost calculations, and CSV export. |
| M5 | All four dashboard/analytics paths pass Chromium acceptance at 1440, 768, 390, and 360 pixels without horizontal overflow or browser exceptions. |
| M6 | TypeScript type-check, FuelTrack React bundle build, existing regression suite, and FuelTrack browser acceptance pass. |
| M7 | The production package contains the generated React host and stylesheet; hosted assets match the deployed candidate. |
| M8 | The repository remains public and all other FuelTrack sections and operational handlers remain unchanged. |

## Migration boundary

React owns Dashboard and Analytics only. All Requests, New Fuel Request, Approvals, LightFuels, and Activity remain on the established compatibility renderer until their own focused migration stages. The legacy renderer is not retired by this milestone.

## Next implementation

After M1–M8 pass, continue with **CP-FT-REACT-01C — Native React Requests Registry and Request Details**, retaining existing request lifecycle operations, filters, search, sorting, pagination, and export behavior.
