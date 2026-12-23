# CP-CRM-TEAMS-03 — Independent Teams restoration

The user corrected the objective: TimeTracker > Employees is a reference, not a replacement for Teams. The CP-CRM-TEAMS-02A roster parity certification is historical only.

## Scope

- Remove the TimeTracker fallback wiring, renderer and projection.
- Restore the existing native Teams console and signed Teams RPC contract; preserve relevant responsive shell fixes.
- Repair the existing content action dispatch that incorrectly depended on a member row, without changing capability checks or performing any live access change.
- When the native service is unavailable, report the dependency explicitly rather than pretending employees are teams.
- Validate native fixture rendering, selection, Users/Content navigation, unavailable and denied reads, and action dispatch.
- No production database, role, membership, content grant, security policy, dependency or repository visibility change.

## Outstanding dependency

The existing Teams client expects apsyntra_teams_snapshot and apsyntra_teams_change. The prior release used the employee fallback because the snapshot service was unavailable. The staged SQL candidate includes permission-bearing operations and is not authorized for activation under the current functionality-only scope. Do not apply it or create a replacement authority path merely to pass acceptance. Native production management remains blocked until an approved canonical Teams backend is available. A separate organizational-only persistence design may be assessed if permission-bearing activation is not desired.

Implementation evidence is this commit; CI and actual-account production acceptance are separate gates. Do not certify a successful live management operation from fixture tests or from the previous employee directory.
