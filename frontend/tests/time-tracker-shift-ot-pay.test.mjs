import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timeTrackerOtPaidMinutes,timeTrackerOtPaidText,TT_OT_PAID_POLICY,
 renderTimeTrackerOvertime,updateTimeTrackerOvertimePreview} from '../time-tracker-overtime.js';
import {TT_LATE_RULES} from '../apps/TimeTracker/time-tracker-late-policy.js';

const sql=readFileSync(new URL('../../supabase/migrations/20261210080000_cp_tt_shift_ot_pay_policy.sql',import.meta.url),'utf8');

test('paid overtime: 30-minute break for requests of 4 hours or more',()=>{
 assert.equal(timeTrackerOtPaidMinutes(239),239);
 assert.equal(timeTrackerOtPaidMinutes(240),210,'4h requested = 3h 30m paid');
 assert.equal(timeTrackerOtPaidMinutes(570),540,'9h 30m requested = 9h paid (next-day grace threshold)');
 assert.equal(timeTrackerOtPaidMinutes(1200),1170);
 for(const bad of [0,-5,1.5,'240',null])assert.equal(timeTrackerOtPaidMinutes(bad),null);
 // 9 paid hours + 4h requested -> 12h 30m Work Duration
 assert.equal(9*60+timeTrackerOtPaidMinutes(240),750);
});

test('the filing form tells the employee what the log will receive',()=>{
 assert.equal(timeTrackerOtPaidText(null),TT_OT_PAID_POLICY);
 assert.equal(timeTrackerOtPaidText(240),'Paid overtime added to the log: 3 hr 30 min (30-minute break deducted for 4 hours or more).');
 assert.equal(timeTrackerOtPaidText(180),'Paid overtime added to the log: 3 hr 00 min (no break deduction under 4 hours).');
 const html=renderTimeTrackerOvertime({requests:[],access:{otContractActive:true,durationOtContractActive:true},
  modalOpen:true,form:{durationMinutes:240},now:new Date('2026-12-10T02:00:00Z')});
 assert.match(html,/data-tt-ot-paid[^>]*>Paid overtime added to the log: 3 hr 30 min \(30-minute break deducted/);

 const nodes=new Map();
 const node=(value='')=>({value,textContent:'',setCustomValidity(){},setAttribute(){},removeAttribute(){}});
 for(const [sel,v] of [['#tt-ot-duration-hours','5'],['#tt-ot-duration-minutes','0'],['[data-tt-ot-paid]',''],['#tt-ot-reason','']])nodes.set(sel,node(v));
 const form={id:'tt-ot-form',querySelector:sel=>nodes.get(sel)||null,querySelectorAll:()=>[]};
 assert.equal(updateTimeTrackerOvertimePreview(form,[],'cloud:x'),true);
 assert.equal(nodes.get('[data-tt-ot-paid]').textContent,'Paid overtime added to the log: 4 hr 30 min (30-minute break deducted for 4 hours or more).');
});

test('Extended employees are shown late after 10:00 AM without a deduction',()=>{
 assert.equal(TT_LATE_RULES.extended.detail,'Late after 10:00 AM (no deduction)');
 assert.equal(TT_LATE_RULES.extended.cutoffMinutes,600);
 assert.match(sql,/IF v_rule IS DISTINCT FROM 'standard' THEN RETURN p_nine_hour; END IF;/);
});

test('migration: shift snapping, OT start, paid minutes and recalculation of old logs',()=>{
 assert.match(sql,/WHEN p_requested>=240 THEN p_requested-30 ELSE p_requested END/);
 assert.match(sql,/v_start:=CASE WHEN v_minute<=360 THEN 360 WHEN v_minute<=420 THEN 420 ELSE 480 END;/);
 assert.match(sql,/RETURN v_start\+INTERVAL '10 hours';/,'paid start + 9 paid hours + 1h lunch');
 assert.match(sql,/AS \$f\$ SELECT p_shift_end \$f\$;/,'OT starts at the shift end');
 assert.match(sql,/sum\(private\.tt_ot_paid_minutes\(r\.duration_minutes\)\)[\s\S]*>=540 THEN\s+RETURN 600;/,'grace needs 9h paid OT');
 // Recalculation runs before the rules change, and every attendance path uses paid minutes.
 assert.ok(sql.indexOf('$recalculate$')<sql.indexOf('$paid_patch$'));
 for(const fn of ['tt_duration_ot_worker_minutes','tt_ot_bound_entitlements','tt_ot_request_completed_credit',
  'tt_ot_attendance_adjust','tt_process_auto_clockouts','timetracker_commit_attendance_raw_gps03',
  'timetracker_attendance_admin_create_historical','timetracker_late_policy_snapshot'])
  assert.match(sql,new RegExp(fn),fn);
 assert.match(sql,/p_minutes:=private\.tt_ot_paid_minutes\(p_minutes\);/);
});
