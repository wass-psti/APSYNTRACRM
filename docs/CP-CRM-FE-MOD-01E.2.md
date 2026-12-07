# CP-CRM-FE-MOD-01E.2 — TimeTracker Log React migration

## Scope and inventory
The existing Log supports ordinary and OJT attendance, seven attendance columns and resizable widths, search, date and range, employee/department/location/status filters, sorting, summary analytics, CSV export, record details, Work Plan, signed GPS evidence, OT display, ordinary individual/bulk correction, time correction, manual attendance, manual clock-out, OJT editing and deletion. The native Log displays the authorized matching record set, not a separate pagination contract.

## Design
Use the existing signed snapshot and delegated controllers. Shared register, analytics, editor and details projections are used by both React and the legacy fallback. React owns the verified Log presentation; mutations, CSV export, permission checks, signed GPS evidence and attendance calculations remain in the existing controller and backend. No new dependency, RPC, migration or authorization rule is introduced by this change. Concurrent Chatroom and TimeTracker late-policy changes are retained in the integration baseline.

## Acceptance register
M1 inventory; M2 shared model and zero additional RPC; M3 React shell; M4 table and resize; M5 filters/sort/export; M6 individual/bulk/admin/OJT editors; M7 details/GPS/Work Plan; M8 focus, draft, filter and scroll synchronization; M9 four viewports, two themes, two presentations; M10 dedicated and existing tests; M11 certified public main merge; M12 exact hosted fingerprint and browser verification.

## Validation
The dedicated SSR and Worker browser suites are added to candidate and hosted production CI. Their results, main merge and hosted release must be verified before declaring acceptance. Browser fixture checks do not constitute production attendance writes. Retain existing authorization and rollback behavior.
