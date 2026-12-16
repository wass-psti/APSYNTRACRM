# CP-FRT-ROUTE-COMPANY-01A — Route-authoritative company selection

## Confirmed defect
The Fund Tracker route parser correctly reads `company=PSTI`, and the route handler stores it in `state.frtRouteCompanyCode`. However, the first Fund Tracker board hydration path selected the company exclusively from a previous successful `state.frtFinance` snapshot. If that snapshot belonged to WAO, the route's PSTI selection was ignored and the page could render the wrong company.

## Implementation
- Resolve the company selection through one small pure helper.
- For standalone Fund Tracker routes, use the validated route company; if omitted, pass null and retain the existing server/default-company behavior.
- For ordinary board navigation, continue to use the current successful signed company snapshot.
- Do not change the route format, backend contract, financial workflow, or authorization behavior.

## Acceptance
- A standalone PSTI route selects PSTI even when the previous snapshot is WAO.
- A standalone WASS route selects WASS even when the previous snapshot is WAO.
- A standalone route without a company does not inherit a stale company.
- Ordinary board navigation continues to preserve its current signed company.
- Invalid company values resolve to null.
- Existing deep links, company switching, and request-detail return navigation remain unchanged.
- No database migration, role change, permission change, new dependency, or training-related execution path is introduced.
