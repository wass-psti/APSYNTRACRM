# CP-FRT-ROUTE-COMPANY-01A — Route-authoritative company selection

## Confirmed defect
The Fund Tracker route parser correctly reads `company=PSTI`, and the route handler stores it in `state.frtRouteCompanyCode`. The ordinary standalone route load uses that value. However, the later shared board/background reconciliation path selected the company exclusively from the previous successful `state.frtFinance` snapshot. If that snapshot belonged to WAO, a background synchronization could replace the requested PSTI view with WAO while the URL still identified PSTI.

## Implementation
- Resolve the company selection through one small pure helper.
- For standalone Fund Tracker routes, use the validated route company during background board reads; if omitted, pass null and retain the existing server/default-company behavior.
- For ordinary board navigation, continue to use its current successful signed company snapshot.
- Do not change the route format, backend contract, financial workflow, or authorization behavior.

## Acceptance
- A standalone PSTI route remains PSTI after background board reconciliation even when an older snapshot belongs to WAO.
- A standalone WASS route remains WASS after background board reconciliation even when an older snapshot belongs to WAO.
- A standalone route without a company does not inherit a stale company.
- Ordinary board navigation continues to preserve its current signed company.
- Invalid company values resolve to null.
- Existing deep links, company switching, and request-detail return navigation remain unchanged.
- No database migration, role change, permission change, new dependency, or training-related execution path is introduced.
