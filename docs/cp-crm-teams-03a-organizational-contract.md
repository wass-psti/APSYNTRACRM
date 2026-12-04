# CP-CRM-TEAMS-03A — Organizational contract candidate

Status: staged, non-production, not a release certification.

## Evidence and decision
Production PostgreSQL 17 catalog inspection confirmed that neither the old Teams tables nor the old snapshot/change functions exist. Existing workspace_members has primary key (workspace_id,user_id); private.tt_employee_departments also keys by workspace/user; private.tt_department_catalog has a workspace/id unique key. public.apsyntra_role_is_admin() resolves the signed current workspace CRM admin; private.ws01_signed_actor_session() is already available. No production DDL or personnel writes were performed.

The former role-management candidate also seeds System Admin authority, supports role grants and computes inherited board access. It must remain unapplied for this organizational-only checkpoint.

## Candidate
The new private feature tables hold independent team names, membership links to canonical workspace people, and a per-workspace mutation revision. No employee records or departments are copied. The new RPC contract is explicitly distinct from the authority-bearing v1 contract: it only supports create, rename, delete, add/remove member, move and add to another team. It reuses the existing signed CRM admin predicate; team membership never confers permission. There is no system team or grant/content/owner-authority action. No existing roles, policies, grants or production objects are modified by this repository commit.

The isolated workflow exercises initial state, create, rename, multiple membership, duplicate rejection, stale revision, cross-workspace/person rejection, grant-action rejection, removal, atomic move, delete and persisted readback. It uses simulated signed-context predicates and synthetic people in disposable PostgreSQL, not live authentication. A successful run is necessary but not sufficient for release.

## Remaining integration and release gates
- Reconcile the frontend with the distinct organizational contract: create capability must not depend on canManageSystemAdmins; never present organizational membership as authority. Existing native v1 client stays unchanged in this staging commit.
- Reuse canonical department metadata via the existing authorized TimeTracker directory/catalog APIs only where already accessible. Do not bypass their existing board/module checks or use department names as team identities. Department projection is not implemented by this candidate.
- Validate actual signed session boundaries, concurrent changes, and canonical references in disposable integration; assess an audit trail and production migration/rollback plan. The candidate is outside supabase/migrations and must not be auto-applied.
- Resolve applicable mainline regression gates before production release; activate only the approved organizational contract, then verify exact assets and actual-account responsive acceptance. Production schema activation requires its normal explicit approval gate. No production certification yet.
