# INTRACOM native activation package — CP-CRM-RELEASE-COORDINATION-01B.1

Status: STAGED ONLY / NOT APPROVED / NOT APPLIED.

The three ordered SQL files in this directory are byte-identical copies of the
previously validated migration candidates at the pinned source revision in
manifest.json. They are deliberately outside supabase/migrations. Do not
apply them, copy them into the replay directory, register ledger rows, or enable
INTRACOM native mode before the existing production activation approval.

Supabase CLI 2.121.0 generated each original filename. Its UTC timestamps
precede the current repository SQL version high-water mark, so the proposed
versions were advanced one second at a time beyond that high-water mark.
They are reserved only in this candidate package, not production ledger entries.
Recheck against current main and the live ledger before registration.
If a collision or newer prerequisite appears, regenerate the version plan and
review it before approval. Preserve all SQL bytes and transaction boundaries.

Activation prerequisites:
- Exact candidate frontend and signed persistence CI pass.
- Confirm six operational departments, OJT_PENDING handling, Management mapping,
  and existing unmatched accounts. No DDA modifications are implied.
- Obtain approved department posting and moderator/backups, explicit HR/IT
  read/post/moderation, group moderation and reporting assignments.
- Confirm current production catalog, migration ledger and rollback/recovery
  readiness. Apply the three files in manifest order through the approved
  migration mechanism; verify eight private tables and six public RPCs.
- Reconcile actual applied version records and source manifest, then verify
  migration replay. Keep native mode disabled until actual signed RPC
  acceptance. Use the coordinated release for flag activation.
- No destructive rollback, invented role grants, training dependencies or
  production test data are included.

If a migration fails, stop at the recorded applied prefix and recover via
the existing migration procedure. If frontend activation fails, revert its
flag through the existing release lane and preserve persisted data.

## Reconciliation against TimeTracker 01B

The pending TimeTracker migration reserves version 20261203120000. The staged INTRACOM versions now follow that reservation; source bytes and order are unchanged. The previous package remains available by its commit ID. These are proposed versions only, not production registration. Recheck current ledger and repository before approved application.
