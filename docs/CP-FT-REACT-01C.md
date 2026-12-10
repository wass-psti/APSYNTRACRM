# CP-FT-REACT-01C — Native React Requests and Submission

## Objective

Migrate the FuelTrack+ All Requests registry and New Fuel Request composer to native React while retaining the existing CRM event handlers, signed domain client, request payload contract, and compatibility renderer.

## Scope

- Native React All Requests registry for both signed and board-only data.
- Expandable request details using only fields present in the source record.
- Existing status filters, search, date range, quick date filters, sorting, pagination, CSV export, and summary-copy actions.
- Native React Vehicle Fuel and Container Refill forms.
- Preserve existing reference option catalogs and all form IDs/names used by the existing payload builder.
- Keep submission delegated to the current CRM form handler and FuelTrackV3DomainClient.submit.
- Keep All Requests and New Fuel Request on the legacy compatibility renderer if React loading fails.

## Technical decisions

- Board-only request rows continue to use fuelTrackRequestsModel.
- Signed request rows use fuelTrackSignedRequestsModel over the verified signed snapshot. The shared application view builds this projection and the New Fuel Request model once; the CRM adapter adds only the board-only projection and existing filter callback.
- Signed and board-only projections remain separate; no board item is substituted for a signed request.
- The New Fuel Request form keeps the existing element IDs and names so fuelTrackNewRequestPayload remains authoritative.
- Cache versions are advanced through the app entrypoint, FuelTrack UI/application module chain, and React host bundle so browsers load the new request views together.
- The existing submit handler retains the client idempotency key, performs a fresh signed read, verifies the created request, and only then reports success.
- Receipt capture remains a later LightFuels refueling action; no receipt upload is added to initial request submission.
- No database migration, schema/RPC change, new permission, role, authorization restriction, or dependency is introduced.
- No model training, gradient descent, backpropagation, or parameter-update process is introduced.

## Acceptance criteria

1. Both signed and board-only All Requests views render through native React.
2. Signed requests retain six status metrics, status filters, search, sorting, expandable verified details, and load-more behavior.
3. Board-only requests retain four metrics, search, date range, quick date filters, status filters, sorting, expandable details, load-more, CSV export, and summary copy.
4. Search, status, date, sort, expansion and pagination continue to use the existing application state and event handlers.
5. Vehicle Fuel and Container Refill forms retain every current field, option catalog, ID, name, and submission payload.
6. Signed submission remains idempotent and is reconciled against a fresh signed read before success is shown.
7. Board-only mode continues to show a disabled submission state and existing signed-service retry action.
8. Existing legacy fallback remains available if the React bundle cannot mount.
9. TypeScript, React bundle build, frontend regression tests, CSS parity, existing FuelTrack Chromium acceptance, and new 01C Chromium acceptance pass.
10. Chromium acceptance covers both request modes and both form modes at 1440, 768, 390, and 360 pixels without horizontal page overflow.

## Out of scope

- Approval decisions and Approvals workspace.
- LightFuels refueling completion, receipt upload, and transaction posting.
- Activity feed.
- Database, RPC, RLS, role, authorization, and production data changes.
