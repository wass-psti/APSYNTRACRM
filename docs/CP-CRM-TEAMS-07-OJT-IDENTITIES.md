# CP-CRM-TEAMS-07 — OJT intern identities in Teams

OJT interns sign in with one shared OJT account and choose their name from the
TimeTracker OJT roster (`private.tt_ojt_interns`). Previously Teams only listed
registered users, so the shared account appeared as one person and an "OJT"
team could not hold the individual interns.

## What changes
- Teams → All users shows an **OJT interns** section: every active intern of an
  enabled shared OJT login, the shared login email, and the intern's teams.
- Inside a team, **Add OJT interns** adds one intern or all active interns not yet
  in the team; **Remove** removes one. Team counts include interns.
- The TimeTracker roster stays the single source of truth: add, rename or
  deactivate interns in TimeTracker → Employees → OJT Interns. A deactivated
  intern disappears from Teams; deleting a team removes its intern memberships.

## Rules
- Organizational only — like user memberships, intern memberships grant no
  application, board or role access. Interns are not Auth users.
- Same CRM administrator gate, revision counter and append-only audit as Teams
  (`ojt_intern_id` column added to the audit).
- No copies of intern data and no new tables outside `private`.

## Database deployment
Migration `supabase/migrations/20261207100000_cp_crm_teams_07_ojt_identities.sql`
(after `20261204105716_cp_crm_teams_03a1_organizational_persistence.sql`).
GitHub merges do not deploy SQL. Until it is applied, Teams works as before and
shows no intern section (the client treats the missing RPC as "not installed").

Disposable verification: `sql/cp-crm-teams-07-ojt-identities-test.sql`
(run in CI by `.github/workflows/cp-crm-teams-03a.yml`).
