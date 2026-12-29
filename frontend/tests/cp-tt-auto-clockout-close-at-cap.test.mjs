import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// CP-TT-AUTO-CLOCKOUT-CLOSE-AT-CAP-01
// Policy: at the cap (or the end of approved OT) the server clocks every
// eligible employee out at that time. The employee's own Clock Out afterwards
// only records GPS (CP-TT-CLOCKOUT-CONFIRM-01) and is required before the next
// clock-in; it never moves the recorded clock-out or the credited hours.
const read = (name) =>
  readFileSync(
    new URL("../../supabase/migrations/" + name, import.meta.url),
    "utf8",
  );
const fix = read("20261229190000_cp_tt_auto_clockout_close_at_cap.sql");
const foreground = read(
  "20261228011800_cp_tt_allowlisted_foreground_gps_clockout.sql",
);

// The worker section the foreground-GPS migration leaves behind (production shape).
const deferredWorker = `
  IF NOT private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN
      ELSIF v_has_ot THEN
        IF v_now>=v_cutoff THEN
          v_status:='PENDING_GPS';
          v_reason:='approved_overtime_ended';
          v_clock_out_at:=v_cutoff;
        ELSE
          v_status:='OVERTIME';
        END IF;
      ELSE
        IF v_now>=v_grace_deadline THEN
          v_status:='PENDING_GPS';
          v_reason:='nine_hour_threshold_grace_expired';
          v_clock_out_at:=v_threshold;
        ELSE
          v_status:='MONITORING';
        END IF;
      END IF;
      IF v_clock_out_at IS NOT NULL AND v_status<>'PENDING_GPS' THEN
        v_out_geo:=pg_catalog.jsonb_build_object('status','not_captured','source','server-auto-clockout');
`;

// Mirror of the migration's rewrite, so the JS check exercises the same rules.
function rewrite(source) {
  return source
    .replace(
      "IF NOT private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN",
      "IF NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN",
    )
    .replace(
      /v_status:='PENDING_GPS';(\s+)v_reason:='approved_overtime_ended';/,
      "v_status:='COMPLETED';$1v_reason:='approved_overtime_ended';",
    )
    .replace(
      /v_status:='PENDING_GPS';(\s+)v_reason:='nine_hour_threshold_grace_expired';/,
      "v_status:='COMPLETED';$1v_reason:='nine_hour_threshold_grace_expired';",
    )
    .replace(
      "IF v_clock_out_at IS NOT NULL AND v_status<>'PENDING_GPS' THEN",
      "IF v_clock_out_at IS NOT NULL THEN -- CP-TT-AUTO-CLOCKOUT-CLOSE-AT-CAP-01",
    );
}

test("the fix undoes exactly what the foreground-GPS migration put in the worker", () => {
  for (const anchor of [
    "v_status:='PENDING_GPS';\n          v_reason:='approved_overtime_ended';",
    "v_status:='PENDING_GPS';\n          v_reason:='nine_hour_threshold_grace_expired';",
    "IF v_clock_out_at IS NOT NULL AND v_status<>''PENDING_GPS'' THEN",
    "IF NOT private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT",
  ])
    assert.ok(foreground.includes(anchor), "foreground migration anchor: " + anchor);
  assert.match(
    fix,
    /'v_status:=''PENDING_GPS'';\(\\s\+\)v_reason:=''approved_overtime_ended'';'/,
  );
  assert.match(
    fix,
    /'v_status:=''PENDING_GPS'';\(\\s\+\)v_reason:=''nine_hour_threshold_grace_expired'';'/,
  );
  assert.match(
    fix,
    /'IF v_clock_out_at IS NOT NULL AND v_status<>''PENDING_GPS'' THEN',\s+'IF v_clock_out_at IS NOT NULL THEN -- CP-TT-AUTO-CLOCKOUT-CLOSE-AT-CAP-01'/,
  );
});

test("a due session is closed by the server at the cap, for every eligible employee", () => {
  const worker = rewrite(deferredWorker);
  assert.doesNotMatch(worker, /v_status:='PENDING_GPS'/);
  assert.doesNotMatch(worker, /tt_auto_clockout_account_allowed/);
  assert.match(
    worker,
    /v_status:='COMPLETED';\s+v_reason:='approved_overtime_ended';\s+v_clock_out_at:=v_cutoff;/,
  );
  assert.match(
    worker,
    /v_status:='COMPLETED';\s+v_reason:='nine_hour_threshold_grace_expired';\s+v_clock_out_at:=v_threshold;/,
  );
  assert.match(worker, /IF v_clock_out_at IS NOT NULL THEN/);
  // Running it again changes nothing.
  assert.equal(rewrite(worker), worker);
});

test("the migration refuses an unexpected worker and only executes a changed one", () => {
  assert.match(
    fix,
    /RAISE EXCEPTION 'Automatic clock-out worker did not match the expected source; no changes applied'/,
  );
  assert.match(fix, /IF patched<>source THEN\s+EXECUTE patched;/);
  assert.ok(fix.includes("strpos(patched,'v_status:=''PENDING_GPS''')>0"));
  assert.match(fix, /'''source'',''server-auto-clockout'''/);
  assert.match(fix, /^BEGIN;/m);
  assert.match(fix, /^COMMIT;/m);
});

test("the three-account list is removed, whatever order the earlier migrations ran in", () => {
  assert.doesNotMatch(fix, /@watchdogautomation\.com\.ph/);
  assert.match(
    fix,
    /DROP TRIGGER IF EXISTS tt_auto_clockout_account_allowlist_guard\s+ON private\.tt_auto_clockout_sessions;/,
  );
  assert.match(
    fix,
    /DROP FUNCTION IF EXISTS private\.tt_auto_clockout_account_allowlist_guard\(\);/,
  );
  assert.match(fix, /DROP FUNCTION private\.tt_auto_clockout_account_allowed\(uuid\);/);
});

test("the staged real-worker acceptance replays the fix before its closure checks", () => {
  const harness = readFileSync(
    new URL("../../scripts/cp-tt-bootstrap-ot02-signed-disposable.sh", import.meta.url),
    "utf8",
  );
  const allowlist = harness.indexOf("20261227160000_cp_tt_auto_clockout_account_allowlist.sql");
  const closeAtCap = harness.indexOf("20261229190000_cp_tt_auto_clockout_close_at_cap.sql");
  assert.ok(allowlist > 0 && closeAtCap > allowlist);
  const deferral = harness.indexOf("20261228011800_cp_tt_allowlisted_foreground_gps_clockout.sql");
  assert.ok(deferral > allowlist && closeAtCap > deferral, "production order: account list, deferral, fix");
  assert.match(harness, /CP_TT_FOREGROUND_GPS_DEFERRAL_REPRODUCED/);
  assert.match(harness, /CP_TT_AUTO_CLOCKOUT_CLOSE_AT_CAP_MIGRATION_PASS/);
  const workflow = readFileSync(
    new URL("../../.github/workflows/cp-tt-bootstrap-ot03.yml", import.meta.url),
    "utf8",
  );
  assert.equal(
    workflow.split("supabase/migrations/20261229190000_cp_tt_auto_clockout_close_at_cap.sql").length - 1,
    2,
  );
});
