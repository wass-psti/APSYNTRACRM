# CP-CRM-APP-ACCESS-03B — Authoritative auxiliary application access

## Scope

Add persisted, workspace-scoped entry access for the six remaining native application registrations:

- FM1 Ticketing (fm1-ticketing)
- Paseo de Lomboy (paseo-de-lomboy)
- Chatroom (chatroom)
- WorkTracer Portal (daily-department-activity)
- IntraCom Portal (intracom)
- WASS/PSTI Inventory (inventory)

## Implementation

- Reuse apsyntra_workspace_module_roles; no parallel permission table or domain membership architecture is introduced.
- Add the six IDs to the existing scoped module constraint.
- Add signed apsyntra_auxiliary_access_snapshot_v1 and apsyntra_auxiliary_access_set_v1 RPCs.
- Store only the access-only role. Grant, revoke and regrant use the existing workspace membership table, optimistic timestamps, and central role-change audit tables.
- Extend wm_auth_access_context with a six-key auxiliary_application_access projection. Existing identity, assignment, workspace and revision fields remain intact.
- Preserve the current inherited entry behavior (true) for users with active Work Management membership. An explicit administrator action records an access-only override; it does not change application-specific roles.
- The existing native board-sync trigger maps none of these six IDs to a Work Board, so these access-only rows do not provision or revoke board memberships.

## Preserved boundaries

This migration does not write to FM1 ticket memberships, Paseo administrator records, Chatroom conversation memberships, WorkTracer department responsibilities, IntraCom department/operational assignments, or Inventory operational roles. Those existing domain contracts continue to determine what users may do inside each application.

No administrator, approver, moderator, manager, or other operational role is assigned by this entry-access integration. No training, retraining, fine-tuning, gradient descent, or model-parameter optimization path is introduced.

## Verification

The isolated PostgreSQL 17 acceptance test covers all six application IDs, explicit grant, idempotent repeat, selective revoke, regrant, stale revision rejection, signed context readback, audit creation, protected/self/non-member denial, Work Management scope, and preservation of an existing TimeTracker operational role.

Hosted signed-session, refresh, re-login, cross-device and full 19-application acceptance remain separate release gates.
