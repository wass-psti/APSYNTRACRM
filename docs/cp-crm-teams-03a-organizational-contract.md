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

## Verified implementation evidence — 2026-12-04

- Runtime/candidate revision: [6e389c57e50f11ef91a4967425265adf0882825e](https://github.com/wass-psti/APSYNTRACRM/commit/6e389c57e50f11ef91a4967425265adf0882825e).
- Focused [workflow 47318694148](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47318694148): both jobs passed; 14/14 frontend tests, disposable PostgreSQL 17 persistence and audit checks, one winner and PT409 stale-revision loser across two database sessions, and native/organizational/unavailable responsive fixtures at nine widths in both themes. Synthetic data and simulated signed context only, not actual-account production acceptance.
- Previous integrated mainline [workflow 47318240535](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47318240535): 4563 passing tests, one failing existing Lucide source-structure assertion in frontend/tests/search-experience.test.mjs:109, two skipped. The final revision's [workflow 47318693668](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47318693668) was still running at evidence capture; seven database jobs had passed. Do not claim full release success from this record.
- Independent cache-bypassed SHA-256 comparison against the final runtime revision: app.js, teams-client.js, teams-controller.js and teams-ui.js differed from hosted production; unchanged teams.css matched. No release bypass or manual deployment was attempted.
- Production catalog confirmed that private.apsyntra_org_teams and both new organizational RPCs remain absent. The existing signed-session function remains available. No production database change, team mutation, role change or grant was performed.

This is intermediate implementation evidence, not a production certification. Actual signed integration, approved organizational-only activation, successful mainline release, hosted fingerprints and authenticated responsive acceptance remain release gates.
