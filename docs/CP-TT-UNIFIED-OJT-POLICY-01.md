# CP-TT-UNIFIED-OJT-POLICY-01 — draft implementation plan

**Not deployable yet.** The draft now includes proposed OJT scheduler/OT lifecycle integration and signed active-policy reads, plus the active Clock shift-start indicator. No changes have been deployed. Do not merge/apply until remaining lifecycle paths, closed-record credits and UI are completed and tested together. Regular employee functions and historical rows are not bulk rewritten.

## Verified production baseline (D.1.2/D.1.3)

- OJT cutoff uses the actual-clock-in legacy threshold and passes requested OT minutes directly.
- The worker has a nine-hour elapsed-time prefilter and derives its closure method from the legacy threshold.
- Admin clock-in correction and historical default closure also call legacy helpers.
- One linked OT request per attendance record; the intern UUID, workspace and board are the identity scope. Never use the shared login as the policy subject.
- OJT snapshots expose actual timestamps and scheduled cutoff, but not the credited shift start or credited regular/OT duration.
- Existing regular employee policy and verified historical corrections must not be rewritten by this change.

## Policy contract

Preserve current minute-level clock-in rules (including 08:00:52 being on time), Manila noon lunch, previous-day grace at 540 approved paid OT minutes, and requested-duration break of 30 minutes at 240 or more. Standard by default; explicit Extended/Flexible overrides must be keyed to the intern, not inherited from shared login. Arrival classification and next-day grace are separate concepts. The foundation supports a single request up to 1200 minutes; regular cumulative entitlement adapters need separate handling so multiple requests each receive their own break deduction.

The preview resolves a bound approved OT first; an unbound approved request is only eligible if its date/session association is unambiguous. It deliberately errors on ambiguous binding; the runtime worker must isolate/report ambiguity and continue other interns rather than fail a whole batch.

## Remaining integration (merge blockers)

- Extract/refactor regular employee wrappers to use the shared primitives without changing results; test existing regression fixtures, cumulative requests and partial/manual closures.
- Implement intern-specific policy storage and authorized management, with standard default. Establish snapshot/effective-policy semantics so later edits do not silently recalculate closed historical attendance.
- Wire OJT cutoff, worker eligibility and closure method, OT approval/rejection/edit/delete, admin clock-in correction, historical manual creation/approved OT. Preserve intern locks, revision checks, request binding, overlaps, audit and actor scope. Bind date-based OT atomically and ensure no request extends two sessions.
- Return signed authoritative shiftCreditStart, regularShiftEnd, otStart, scheduledCutoff, paid/requested OT and actual credited duration components through personal/admin/shared OJT reads. No GPS or privileged identity leakage. Preserve intentional manual closures.
- Update frontend projectOjtAttendance and reconcileOjtAttendanceSnapshot, the shared-read projection in time-tracker-native.js, and projectTimeTrackerOjtView in time-tracker-ui.js. They currently discard or recompute policy fields. Display **9-Hour Shift Starts At** on the same Clock card as employees; use signed credited start for progress, signed cutoff for countdown, and signed actual credit for Log/Overview/My Hours/Reports. Show policy unavailable if required data is absent rather than inventing a shift. OT entry/list/approval/export should use hours and minutes, retaining integer minutes in storage.
- Verify manual attribution, offsite history and read-only permissions independently. Preserve existing OJT identity chooser and access scope.
- Historical OJT reconciliation is separate, read-only inventory first, review manually closed/admin-edited/ambiguous records, then guarded backups and audits if authorized.

## Test gates

The migration includes eleven executable calculation assertions (not yet executed). Run full database replay and frontend tests; additionally test identity isolation, two interns sharing a login with different exemptions, early/late arrival, 239/240/1200-minute OT, grace 539/540, lunch and overnight, approve/reject/edit/delete, unbound request binding, manual early exit, overlap rejection, concurrent worker and reviewer, stale revisions, signed scope, and employee regression. Confirm displayed Regular + OT = Total at stored precision and hours/minutes format.

## Rollout

Keep PR draft until all blockers pass. Apply a single reviewed new migration in staging first. Verify scheduler and UI together, then production preflight and deploy. No existing migrations or historical regular attendance should be changed. Do not run the foundation migration in production now.

## Second implementation increment

- `20261215084000_cp_tt_unified_ojt_scheduler_lifecycle.sql`: cutoff uses intern-scoped policy; scheduler evaluates open sessions without an elapsed-nine-hour gate, isolates errors, checks overlap, and binds uniquely eligible approved requests with audit. Approval/rejection routes to the same reconciliation as editing/deletion. Existing role gates and request revision checks remain. Explicit OT changes to old automatic OJT logs can recalculate them under the new policy; migration must not be deployed until effective policy versioning/historical handling is resolved.
- `20261215085000_cp_tt_unified_ojt_signed_active_policy.sql`: adds active-only signed shift policy to the three existing read RPCs, without expanding scopes. Missing/ambiguous policy returns unavailable; completed historical rows are intentionally excluded.
- OJT personal/shared projections validate the policy payload; the active Clock displays **9-Hour Shift Starts At** and uses the signed scheduled cutoff when present. Two frontend regression cases cover signed policy and missing/invalid data.
- Outstanding: credited progress/totals across live and closed records, administrator clock-in corrections and historical manual entries, per-intern policy management and effective policy snapshots, all remaining UI parity and duration formatting, full lifecycle integration tests and migration replay. Tests have not been executed locally. Do not merge.


## Follow-up after #1538 merged (2026-12-15)

All 31 reported workflows passed on the final #1538 head. The historical baseline replay explicitly excludes the three new OJT migrations as repository-only, so green CI does **not** establish that those migrations ran successfully. Production deployment is not established by the GitHub merge.

This follow-up is frontend-only: live credited work for an active OJT with signed policy starts at the credited shift, excludes lunch, caps at the scheduled cutoff and uses the signed target (including shortened late shifts and long approved OT). Wall-clock elapsed time remains distinct. The signed active policy is also retained by the admin Log projection and displayed in active Log shift/OT start labels. Historical completed OJT durations are not changed; no new migration is included.

Before applying #1538's SQL, run the read-only catalog and ledger preflight below in production. Do not execute any candidate migrations or historical attendance updates until the effective-policy history, admin correction paths and disposable database integration are complete. If some migrations are already installed, report the exact result rather than rerunning them.

```sql
SELECT
  EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations
          WHERE version = '20261215083000') AS foundation_registered,
  EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations
          WHERE version = '20261215084000') AS scheduler_registered,
  EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations
          WHERE version = '20261215085000') AS signed_policy_registered,
  to_regprocedure('private.tt_calculate_shift_policy(timestamptz,text,bigint,integer)')
    IS NOT NULL AS foundation_exists,
  to_regprocedure('private.tt_ojt_active_policy(private.tt_ojt_attendance)')
    IS NOT NULL AS active_policy_exists,
  COALESCE(strpos(pg_get_functiondef(
    to_regprocedure('private.tt_ojt_cutoff(private.tt_ojt_attendance)')),
    'tt_ojt_policy_preview') > 0,false) AS cutoff_uses_unified_policy,
  COALESCE(strpos(pg_get_functiondef(
    to_regprocedure('private.tt_process_ojt_auto_clockouts()')),
    'tt_ojt_policy_preview') > 0,false) AS scheduler_uses_unified_policy,
  (SELECT count(*) FROM private.tt_ojt_attendance
    WHERE clock_out_at IS NULL) AS active_ojt_sessions,
  (SELECT count(*) FROM private.tt_ojt_attendance
    WHERE clock_out_at IS NOT NULL) AS completed_ojt_sessions;
```

Remaining merge/deployment gates: policy versioning, explicit intern exemption management, manual/admin corrections, signed finalized regular/OT/total credits and their historical protection, all reports and OT hours/minutes formatting, manual attribution/offsite history, actual disposable lifecycle replay and separate historical review. The three migrations from #1538 have not been amended.


## Increment 03 — persistent policy and finalized attendance credit

Production preflight returned all six deployment booleans false. The subsequent inventory had one active and nine completed OJT sessions with no associated OT. Audit verified a November 24 elapsed-hour closure defect, December 9/11 legacy shift cutoffs, and a November 23 manually closed unusually long session. Preserve the five other completed records. November 24, December 9 and December 11 are only correction candidates; confirm effective dates, authorization and exact audit CAS revisions separately. November 23 requires HR confirmation. No production data was changed.

Migration 20261215090000 adds a versioned session snapshot, per-intern rule (default standard), pinned prior-day paid OT, persisted regular/OT millisecond credits, generated total and calculation timestamp. Existing completed sessions remain unversioned and are not bulk corrected. Active sessions are adopted with a timestamp-preserving audit entry. New/closed versioned sessions compute actual eligible credit from the frozen rule and current explicitly associated entitlement. Manual closures keep their actual timestamp; actual OT is capped at approved paid duration, not credited merely because it was approved. Explicit OT changes on legacy closed records fail closed for historical review. Signed readers expose final credits only for versioned records. Log and personal/overview projections consume these values; legacy rows retain the pre-existing display rather than inventing a snapshot.

The disposable OJT workflow now runs the actual three #1538 migrations plus this migration after the previous fixture suite, with the exact production credited-duration and paid-OT helper bodies. Assertions cover legacy protection, identity isolation, fixed effective rule, partial/manual OT approval/edit/delete, late automatic closure and signed totals. Historical M45 replay remains unchanged and explicitly excludes unapplied versions. The new checks must pass; the historical replay alone is not acceptance.

Still required before production activation: admin clock-in-only correction and historical manual default cutoff integration (legacy paths remain), explicit intern exemption management, manual attribution/offsite note parity, full report/export and OT format review, separate historical correction plan and deployment runbook. The trigger caps unapproved time after shift end for new versioned sessions; confirm this matches HR treatment of manual late clock-outs. Use a controlled maintenance deployment so no scheduler invocation runs between the prerequisite migrations and this migration. Do not run them in production individually yet.


## Increment 04 — administrative corrections and historical manual attendance

PR #1540 merged; its final GitHub head reported 30 successful workflows, including the disposable PostgreSQL OJT migration/authorization job. Production installation remains unverified beyond the earlier negative preflight.

The new migration 20261215100000 patches only the existing signed OJT administrative correction and manual creation RPCs, retaining their authorization, CAS revision, intern advisory lock, and append-only audit. A versioned automatic closure with a clock-in-only correction recalculates its cutoff using the pinned rule and previous-day grace (same Manila date); explicit clock-out corrections remain authoritative. Historical automatic rows without a known policy version require an explicit verified clock-out for clock-in-only corrections. Cross-date changes with linked OT or approved unbound OT on either date require separate binding review. Time changes that overlap another session are rejected.

For newly created historical manual records without a supplied clock-out, use the effective intern's policy and eligible approved OT, including date-based OT filed before attendance. Explicit manual timestamps are preserved. The original requested clock-out (including null) is recorded in the existing admin-create audit receipt, so a retry does not silently change the default cutoff when the current rule changes. Historical closed rows are not bulk rewritten. Existing regular employee functions are untouched.

The actual fifth migration is appended to the disposable OJT suite with tests for preapproved OT, manual creation and retry, explicit early departure, cross-date binding guard, automatic clock-in correction, overlap prevention and legacy protection. The integrity manifest and historical repository-only exclusion set are updated; this does not certify deployment. New acceptance results are pending.

Remaining production gates: authorized intern late-rule management, manual-entry attribution and offsite note history, report/export/OT-format acceptance, confirmation of manual unapproved-time credit cap, controlled deployment and separate historical repair authorization. Do not execute the five migrations individually in production. No data corrections have been performed.


## Increment 05 — administrative and HR metadata parity

PR #1541 is merged; its final head reported 27 successful workflows, including OJT acceptance. The sixth candidate migration, 20261215110000, adds signed per-intern late-rule list/set for System Admin, IT Administrator and HR, with expected-rule CAS, reason, scoped intern lock and append-only audit. Default Standard; Extended/Flexible do not mutate an existing frozen session. System/IT can reach the rule dialog via Employees → OJT interns; HR via the Log toolbar without roster write access. The existing authorization remains server-enforced.

HR and System Admin have a narrow revision-checked offsite note correction RPC and Log detail action. Nonempty text up to 500 characters and a reason are required; no clock time, location, GPS or credit changes are accepted through this endpoint. IT remains time-only. Manual-entry attribution and newest 20 note changes are projected from private audit evidence through the signed readers. New audit events capture the actor name and role at event time. Older events without these fields are labeled Historical administrator rather than claiming the actor's current role applied in the past. No historical audit rows are rewritten, no raw before/after audit payload or actor UUID is exposed.

New frontend and disposable SQL acceptance cases check actor redaction, frozen policy, individual identity isolation, CAS and denial of unauthorized changes. The sixth actual migration is included in the OJT disposable runner and registered in the source integrity manifest and historical replay exclusion list. CI and browser interaction are not yet verified.

Remaining: final frontend/report/export/OT-format review, HR confirmation of unapproved late manual time treatment, controlled deployment of the complete validated migration sequence, and explicitly authorized historical repairs. The production database has not been changed by this increment. Do not install the candidate migrations separately.


## Increment 06 — final presentation and reporting parity

PR #1542 is merged and the reported final-head workflows succeeded. This follow-up is frontend-only. The existing signed OJT attendance sources now feed the same effective arrival classification, finalized credits and live cutoff-aware credit into the workspace Overview and selected intern Overview. Workspace merging only includes already-authorized rows, deduplicates by prefixed attendance ID, and leaves personal scope restricted to the selected intern. Log/Reports/Calendar use the same signed attendance projection; My Hours retains personal attendance scope and uses the intern-specific OT owner key.

The Log hours detail now shows frozen Regular/OT/Total for versioned OJT sessions. Approved paid entitlement and finalized actual overtime are distinct. OJT request indicators match intern ID, Philippine date and exact attendance binding, not an arbitrary date-only request. The OT marker uses actual signed OT even when a late session's total is below nine hours. Log and Reports CSV use the same authorized OT request collection as their displayed rows. Overtime-only summaries display hours/minutes rather than decimal hours or clock-style aggregates. Existing precise HH:MM:SS attendance durations and CSV columns remain unchanged to preserve seconds and compatibility. The old own-OT compatibility projection accepts the current 1,200-minute upper bound rather than 960 minutes. No regular employee calculation or database schema is changed.

New regression cases exercise the same frozen total across Log, Overview, Reports, My Hours and CSV, identity-bound OT matching, long duration formatting, scoped Overview, and late-session credited OT. CI results and physical production browser interaction remain unverified for this candidate. Existing signed read limits are unchanged; no broader permission or complete historical export capability is claimed.

### Production release gates (not deployment authorization)

1. Verify the latest candidate CI and actual disposable PostgreSQL acceptance on main. Confirm the production migration ledger and function catalog have not changed since D.2.1.
2. Confirm HR's treatment of unapproved time beyond the regular shift and the historical correction effective dates. Preserve intentional manual closures and the abnormal November 23 record pending HR verification.
3. Prepare a controlled deployment with recoverable schema/data backup, scheduler/attendance maintenance coordination, and all six reviewed migrations in order: 20261215083000, 20261215084000, 20261215085000, 20261215090000, 20261215100000, 20261215110000. Do not apply them individually while the OJT worker is running.
4. Verify ledger, schema, function definitions, grants, scheduler health, actual active/closed credits, signed reads, scoped UI permissions and OT lifecycle. Reconcile historical records only in a separate, explicitly authorized revision-checked repair with before/after audit.
5. Confirm production browser acceptance with System Admin, HR, IT Administrator and a selected OJT identity; check Clock, Log, Overview, Reports, Calendar, My Hours, OT filing/decision/edit/delete and CSV. No historical timestamps are changed by this frontend increment.
