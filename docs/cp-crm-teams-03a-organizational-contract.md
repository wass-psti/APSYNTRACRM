# CP-CRM-TEAMS-03A — Organizational contract candidate

Status: staged, non-production, not a release certification.

## Evidence and decision
Production PostgreSQL 17 catalog inspection confirmed that neither the old Teams tables nor the old snapshot/change functions exist. Existing workspace_members has primary key (workspace_id,user_id); private.tt_employee_departments also keys by workspace/user; private.tt_department_catalog has a workspace/id unique key. public.apsyntra_role_is_admin() resolves the signed current workspace CRM admin; private.ws01_signed_actor_session() is already available. No production DDL or personnel writes were performed.

The former role-management candidate also seeds System Admin authority, supports role grants and computes inherited board access. It must remain unapplied for this organizational-only checkpoint.

## Candidate
The new private feature tables hold independent team names, membership links to canonical workspace people, a per-workspace mutation revision and an atomic mutation audit. No employee records or departments are copied. The new RPC contract is explicitly distinct from the authority-bearing v1 contract: it only supports create, rename, delete, add/remove member, move and add to another team. It reuses the existing signed CRM admin predicate; team membership never confers permission. There is no system team or grant/content/owner-authority action. No existing roles, policies, grants or production objects are modified by this repository commit.

The isolated workflow exercises initial state, create, rename, multiple membership, duplicate rejection, stale revision, cross-workspace/person rejection, grant-action rejection, removal, atomic move, delete, audited readback and competing revisions in two database sessions. It uses simulated signed-context predicates and synthetic people in disposable PostgreSQL, not live authentication. Frontend fixtures exercise both signed contracts, unavailable/denied behavior, creation independent of System Admin capability, optional department reference and responsive geometry. Mutation arguments are action-specific; irrelevant identifiers cannot contaminate audit metadata. Organizational readback verifies the actual created, renamed, deleted or changed membership record in addition to the receipt revision. A successful run is necessary but not sufficient for release.

## Remaining integration and release gates
- Frontend now recognizes the distinct organizational contract when the old native snapshot RPC is absent. Denied or malformed responses do not fall through. Organizational create capability is independent of System Admin capability; grant/content/owner-authority actions and unsupported image/duplicate controls are not offered in organizational mode. Legacy native mode is preserved.
- The optional department reference is a read-only call to the existing signed TimeTracker department directory RPC, only when the canonical board exists in the current board manifest. Identity, workspace, board and assignment shape are checked before enriching existing member rows. A missing or denied reference never changes team membership or replaces teams.
- Validate actual signed session boundaries and canonical references in a full disposable integration and prepare a production migration/rollback plan. The candidate is outside supabase/migrations and must not be auto-applied.
- Resolve applicable mainline regression gates before production release; activate only the approved organizational contract, then verify exact assets and actual-account responsive acceptance. Production schema activation requires its normal explicit approval gate. No production certification yet.
