import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderReferenceCalendar,renderReferenceReports} from '../time-tracker-reference-pages.js';
import {TT_SHARED_READ_ROLES,TT_LOG_GPS_ROLES,TT_GPS_EVIDENCE_ROLES} from '../time-tracker-native.js';

const row=(id,owner,name,clockIn,clockOut)=>Object.freeze({id,ownerId:'cloud:'+owner,name,clockIn,clockOut,
 department:'Engineering',location:'Office-Base Duty',status:clockOut?'Completed':'Active',
 classification:'On time',creditedMs:clockOut?9*3600000:null});
const mine=row('r1','u1','Angelica Señagan','2026-12-07T00:00:00Z',null);
const peers=[mine,row('r2','u2','Julian Pagsuguiron','2026-12-06T22:00:00Z',null),
 row('r3','u3','Lex Señagan','2026-12-07T00:10:00Z',null),row('r4','u2','Julian Pagsuguiron','2026-12-04T22:00:00Z','2026-12-05T08:00:00Z')];
const snapshot={status:'VERIFIED_READ',records:[mine],log:{scope:'OWN_ATTENDANCE_ONLY',rows:[mine]},
 sharedRead:{log:{scope:'AUTHORIZED_WORKSPACE_TEAM',rows:peers},internAttendance:[],overtime:[]},
 otRequests:[],access:{userId:'u1',moduleRole:'Employee',otContractActive:false}};
const now=new Date('2026-12-07T06:00:00Z');

test('Calendar counts everyone present, not only the signed-in employee', () => {
 const html=renderReferenceCalendar(snapshot,now,'2026-12','');
 assert.match(html,/3 present/,'Dec 7 has three people in the workspace');
 assert.ok(!/>1 present</.test(html.split('data-day="2026-12-07"')[1].slice(0,400)));
});

test('Reports include other employees', () => {
 const html=renderReferenceReports(snapshot,now,'all',{},false);
 assert.match(html,/Julian Pagsuguiron/);
 assert.match(html,/Lex Señagan/);
 assert.match(html,/4 matching sessions/);
});

test('every TimeTracker role reads shared rows and recorded GPS; GPS page stays privileged', () => {
 for(const r of ['Employee','OJT','Supervisor','Finance'])assert.ok(TT_SHARED_READ_ROLES.includes(r));
 for(const r of ['Employee','OJT','Supervisor','Finance','HR','System Admin','IT Administrator'])assert.ok(TT_LOG_GPS_ROLES.includes(r));
 assert.deepEqual([...TT_GPS_EVIDENCE_ROLES],['Supervisor','HR','System Admin']);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/logGpsEligible:timeTrackerLogGpsEligible\(\)/);
 assert.match(app,/void loadTimeTrackerLogGps\(routeSerial,opened\)/);
});

test('migration opens GPS and leave visibility without widening decisions', () => {
 const sql=readFileSync(new URL('../../supabase/migrations/20261207140000_cp_tt_visibility_01_workspace_wide.sql',import.meta.url),'utf8');
 assert.match(sql,/private\.tt_role_in_workspace\(v_actor,v_ws\) IS NOT NULL\),false\)/);
 assert.match(sql,/d613280d-907b-418f-b872-c0f6dd53e580/);
 assert.match(sql,/FROM private\.tt_lrm_requests r WHERE r\.workspace_id=p_workspace\),'\[\]'::jsonb\)/);
 assert.match(sql,/b\.workspace_id=p_workspace AND \(v_review OR b\.employee_id=v_actor\)/,'balances stay private');
 assert.ok(!/FUNCTION public\.timetracker_lrm_(decide|adjust)/.test(sql),'decision RPCs unchanged');
});
