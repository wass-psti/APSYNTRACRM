import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sql=readFileSync(new URL('../../supabase/migrations/20261227160000_cp_tt_auto_clockout_account_allowlist.sql',import.meta.url),'utf8');

test('automatic clock-out allowlist contains exactly the three designated accounts',()=>{
  const emails=[
    'lmsenagan@watchdogautomation.com.ph',
    'asenagan@watchdogautomation.com.ph',
    'mvasquez@watchdogautomation.com.ph'
  ];
  for(const email of emails) assert.ok(sql.includes("'"+email+"'"));
  assert.equal((sql.match(/@watchdogautomation\\.com\\.ph/g)||[]).length,3);
  assert.ok(sql.includes('lower(u.email) IN'));
});

test('the scheduler worker checks the allowlist independently of shared OT eligibility',()=>{
  assert.ok(sql.includes('private.tt_auto_clockout_account_allowed(v_session.employee_id) OR NOT private.tt_auto_clockout_employee_eligible'));
  assert.ok(sql.includes('pg_get_functiondef(\'private.tt_process_auto_clockouts()\'::regprocedure)'));
  assert.ok(sql.includes('Automatic clock-out worker eligibility baseline differs'));
});

test('non-allowlisted scheduler metadata is cancelled without changing attendance or OT data',()=>{
  assert.ok(sql.includes('BEFORE INSERT OR UPDATE ON private.tt_auto_clockout_sessions'));
  assert.ok(sql.includes("NEW.status:='CANCELLED'"));
  assert.ok(sql.includes("WHERE status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')"));
  assert.ok(sql.includes('NOT private.tt_auto_clockout_account_allowed(employee_id)'));
  assert.doesNotMatch(sql,/UPDATE public\\.module_state_entries|UPDATE public\\.timetracker_ot_requests|DELETE FROM public\\.timetracker_ot_requests/);
});

test('existing OT cutoff engine, OT RPCs and manual attendance contracts are not replaced',()=>{
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION private\\.tt_process_auto_clockouts/);
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION private\\.tt_reconcile_auto_clockout_sessions/);
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION public\\.timetracker_ot_(submit|decide)/);
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION public\\.timetracker_attendance_(commit|admin_create)/);
});
