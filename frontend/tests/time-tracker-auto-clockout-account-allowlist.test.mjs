import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sql=readFileSync(new URL('../../supabase/migrations/20261227160000_cp_tt_auto_clockout_account_allowlist.sql',import.meta.url),'utf8');

test('automatic clock-out allowlist contains exactly the three designated accounts',()=>{
  const emails=[...sql.matchAll(/'([^']+@watchdogautomation\\.com\\.ph)'/g)].map(match=>match[1]);
  assert.deepEqual(emails,[
    'lmsenagan@watchdogautomation.com.ph',
    'asenagan@watchdogautomation.com.ph',
    'mvasquez@watchdogautomation.com.ph'
  ]);
  assert.match(sql,/lower\\(u\\.email\\) IN/);
});

test('scheduler metadata is cancelled for non-allowlisted accounts without changing attendance or OT data',()=>{
  assert.match(sql,/BEFORE INSERT OR UPDATE ON private\\.tt_auto_clockout_sessions/);
  assert.match(sql,/NEW\\.status:='CANCELLED'/);
  assert.match(sql,/WHERE status IN \\('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR'\\)/);
  assert.match(sql,/NOT private\\.tt_auto_clockout_account_allowed\\(employee_id\\)/);
  assert.doesNotMatch(sql,/UPDATE public\\.module_state_entries|UPDATE public\\.timetracker_ot_requests|DELETE FROM public\\.timetracker_ot_requests/);
  assert.match(sql,/private\\.tt_auto_clockout_account_allowed/);
});

test('existing automatic OT cutoff engine and manual attendance contracts are not replaced',()=>{
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION private\\.tt_process_auto_clockouts/);
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION private\\.tt_reconcile_auto_clockout_sessions/);
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION public\\.timetracker_ot_(submit|decide)/);
});
