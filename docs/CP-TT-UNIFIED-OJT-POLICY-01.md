# CP-TT-UNIFIED-OJT-POLICY-01 — draft implementation plan

**Not deployable yet.** The foundation migration is additive. It does not switch the OJT scheduler, change regular employee functions, or rewrite existing attendance. Do not merge/apply until the signed reads, lifecycle paths and UI are completed and tested together.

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
