import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// CP-TT-AUTO-CLOCKOUT-ALL-ACCOUNTS-01 + CP-TT-SHIFT-CAP-01
// Policy: every employee's day closes at the regular shift end (9 paid hours, lunch
// excluded) or the end of approved OT. The employee's own clock-out is GPS evidence and
// never extends the paid day.
const read = (name) =>
  readFileSync(
    new URL("../../supabase/migrations/" + name, import.meta.url),
    "utf8",
  );
const restore = read(
  "20261227210000_cp_tt_auto_clockout_all_accounts_restore.sql",
);
const cap = read("20261227210100_cp_tt_shift_cap_enforcement.sql");

test("automatic clock-out is restored for every eligible account", () => {
  assert.doesNotMatch(
    restore,
    /@watchdogautomation\.com\.ph/,
    "no e-mail list of any kind",
  );
  assert.match(
    restore,
    /DROP TRIGGER IF EXISTS tt_auto_clockout_account_allowlist_guard/,
  );
  assert.match(
    restore,
    /DROP FUNCTION IF EXISTS private\.tt_auto_clockout_account_allowlist_guard\(\)/,
  );
  assert.match(
    restore,
    /DROP FUNCTION private\.tt_auto_clockout_account_allowed\(uuid\)/,
  );
  // Worker goes back to the shared eligibility check, exact inverse of 20261227160000.
  assert.match(
    restore,
    /restored constant text:='IF NOT private\.tt_auto_clockout_employee_eligible\(v_session\.workspace_id,v_session\.board_id,v_session\.employee_id\) THEN'/,
  );
  // Sessions the allowlist cancelled and that are still open are monitored again.
  assert.match(
    restore,
    /last_error='Account is not enabled for automatic clock-out'/,
  );
  assert.match(restore, /SET status='MONITORING'/);
  // Attendance and OT data are never written.
  assert.doesNotMatch(
    restore,
    /UPDATE public\.module_state_entries|timetracker_ot_requests/,
  );
});

test("a late employee clock-out closes at the cutoff and keeps the press as evidence", () => {
  assert.match(
    cap,
    /CREATE OR REPLACE FUNCTION private\.tt_clock_out_policy_cap\(/,
  );
  // Only scheduler-managed sessions, and only after the stored shift end.
  assert.match(cap, /IF NOT FOUND OR p_pressed<v_session\.threshold_at THEN/);
  // Same cutoff as the scheduler: shift end plus OT allocated from the open session.
  assert.match(
    cap,
    /private\.tt_duration_ot_worker_minutes\(\s*p_workspace,p_employee,p_record_id,p_clock_in,v_threshold,p_state\)/,
  );
  assert.match(cap, /RETURN private\.tt_session_ot_cutoff\(/);
  // Closed exactly like the scheduler would have closed it.
  assert.match(cap, /'automatic',true,/);
  assert.match(cap, /'nine_hour_threshold_grace_expired'/);
  assert.match(cap, /'approved_overtime_ended'/);
  assert.match(cap, /'source','server-auto-clockout'/);
  assert.match(cap, /private\.tt_ot_auto_record_ledger\(v_record,/);
  assert.match(
    cap,
    /private\.tt_apply_shift_credit\(p_workspace,p_employee,v_record\)/,
  );
  // The press and its GPS become the actual clock-out (no "still need to clock out" block).
  assert.match(cap, /INSERT INTO private\.tt_clockout_confirmations\(/);
  // Wired into the raw engine behind timetracker_attendance_commit_v2.
  assert.match(
    cap,
    /private\.tt_clock_out_policy_cap\(ws,caller,elem,committed_at,p_geo,private\.tt_apply_shift_credit\(ws,caller,\(/,
  );
});

test("admin edits and admin clock-outs store the policy credit", () => {
  assert.match(
    cap,
    /CREATE OR REPLACE FUNCTION private\.tt_attendance_policy_credit_ms\(/,
  );
  assert.match(
    cap,
    /v_end:=CASE WHEN v_cutoff IS NULL THEN v_out ELSE LEAST\(v_out,v_cutoff\) END;/,
  );
  assert.match(
    cap,
    /v_start:=COALESCE\(private\.tt_shift_credit_start\(p_workspace,p_employee,v_in\),v_in\);/,
  );
  assert.match(cap, /private\.tt_shift_change_credited_ms\(v_start,v_end\)/);
  // An explicit manual duration (System Admin) still wins; location-only edits keep the credit.
  assert.match(cap, /jsonb_typeof\(p_patch->'creditedMsOverride'\)='number'/);
  assert.match(
    cap,
    /p_patch \?\| ARRAY\['clockInAt','clockOutAt','creditedMsOverride','status','employeeId','ownerId'\]/,
  );
  assert.match(
    cap,
    /private\.tt_attendance_edit_policy_credit\(v_workspace,private\.tt_attendance_admin_apply_patch\(r\.value,p_patch,v_actor,v_workspace,p_reason\),p_patch\)/,
  );
  assert.match(
    cap,
    /v_after:=private\.tt_attendance_with_policy_credit\(v_workspace,v_after\);/,
  );
});

test("the cap reuses the policy rules and leaves exempt cases alone", () => {
  // Shift end per rule (Standard, grace, Extended, Flexible, Change Shift) comes from one place.
  assert.match(cap, /private\.tt_auto_clockout_session_threshold\(/);
  assert.doesNotMatch(
    cap,
    /CREATE OR REPLACE FUNCTION private\.tt_(late_aware_threshold|shift_credit_start|apply_shift_credit|process_auto_clockouts)\b/,
  );
  // Shared OJT login and approved legacy time-range OT days are not capped.
  assert.match(cap, /d613280d-907b-418f-b872-c0f6dd53e580/);
  assert.match(cap, /r\.ot_policy='legacy-range' AND r\.status='Approved'/);
  // Every patch refuses on drift and is skipped on a re-run.
  for (const message of [
    "Employee clock-out baseline differs",
    "Admin attendance edit baseline differs",
    "Admin clock-out baseline differs",
    "Shift cap wiring incomplete",
  ])
    assert.ok(cap.includes(message), message);
  assert.doesNotMatch(
    cap,
    /UPDATE public\.module_state_entries/,
    "existing logs are not rewritten",
  );
  assert.match(cap, /^BEGIN;/m);
  assert.match(cap, /^COMMIT;/m);
});

test("the edit form describes automatic duration as the shift policy", () => {
  for (const file of [
    "../time-tracker-record-management.js",
    "../apps/TimeTracker/ui/components/TimeTrackerLogCorrectionEditors.js",
  ]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(
      source,
      /never past the regular shift \(9 paid hours, lunch excluded\) plus approved OT/,
    );
    assert.match(source, /Calculate from timestamps \(shift policy\)/);
  }
});
