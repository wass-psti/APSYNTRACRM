# CP-PLATFORM-RENDER-STABILITY-01A — Shared Shell and TimeTracker Map Lifecycle

## Objective
Prevent same-route background refreshes from destroying and recreating stable TimeTracker map instances while retaining the existing shell, route, signed evidence, and application contracts.

## Confirmed root cause
The shared `shell()` function called `disposeTimeTrackerMaps()` unconditionally before checking whether the existing signed shell and route could be reused. The same render then attempted to mount maps again. This destroyed Leaflet instances even when the corresponding DOM host and signed GPS point set had not changed.

## Implementation
- Dispose all TimeTracker maps only when the signed shell identity, route, or hash changes.
- Reconcile map instances against their current connected host and signed point-set signature.
- Retain an existing map when its host and point set are unchanged.
- Update the existing map theme in place.
- Dispose detached hosts, empty projections, and changed point sets before mounting the replacement.
- Run reconciliation even when the current route has no map configuration, so stale instances are released.

## Acceptance
- Same-route background refresh does not dispose an unchanged map.
- A detached host, empty point set, or changed signed GPS point set is disposed.
- A changed theme does not remount the map.
- Route or signed identity changes still dispose prior map instances.
- Existing TimeTracker map authorization, GPS filtering, Leaflet assets, and attendance workflows remain unchanged.
- No database migration, role change, permission change, or new dependency is introduced.
- No training, gradient descent, backpropagation, or model-parameter update path is introduced.
