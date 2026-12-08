import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectTimeTrackerLog,timeTrackerManualEntry} from '../time-tracker-history.js';
import {renderTimeTrackerLog} from '../time-tracker-log.js';
import {manualAttendanceDefinitelyRejected,manualAttendanceOvertimeNote} from '../apps/TimeTracker/time-tracker-manual-attendance-ui.js';

const viewer='21000000-0000-4000-8000-000000000002';
const dale='21000000-0000-4000-8000-000000000001';
const directory=[{id:viewer,display_name:'Peer Viewer',status:'active'},{id:dale,display_name:'Dale M. Rusiana',status:'active'}];
const manualEntry={addedByName:'Lucky Ampalayohan',addedByRole:'System Admin',
 reason:'Sir Dale does not have APSYNTRA CRM Access in his phone yet',addedAt:'2026-12-08T02:27:07.302Z'};
const state={version:1,records:[
 {id:'m1',ownerId:'cloud:'+dale,
  clockIn:{timestamp:'2026-12-03T23:00:00.000Z',location:'Local Field Works',department:'Engineering'},
  clockOut:{timestamp:'2026-12-04T11:30:00.000Z',manualMethod:'standard_nine_credited_hours'},
  manualEntry,overtimeAdjustments:{r1:{minutes:120},r2:{minutes:30}}},
 {id:'n1',ownerId:'cloud:'+dale,
  clockIn:{timestamp:'2026-12-02T00:00:00.000Z',location:'Office-Base Duty',department:'Engineering'},
  clockOut:{timestamp:'2026-12-02T10:00:00.000Z',automatic:true}}
]};
const now=new Date('2026-12-08T03:00:00Z');

test('manual entry attribution keeps display fields only',()=>{
 assert.equal(timeTrackerManualEntry({}),null);
 assert.equal(timeTrackerManualEntry({manualEntry:{addedByName:'   '}}),null);
 const entry=timeTrackerManualEntry({manualEntry:{...manualEntry,addedBy:'20000000-0000-4000-8000-000000000001',reason:'x'.repeat(700)}});
 assert.equal(entry.addedByName,'Lucky Ampalayohan');
 assert.equal(entry.addedByRole,'System Admin');
 assert.equal(entry.reason.length,500);
 assert.equal('addedBy' in entry,false);
 assert.equal(timeTrackerManualEntry({manualEntry:{addedByName:'A',addedAt:'not a time'}}).addedAt,null);
});

test('every account sees who added a manual log, the reason and the approved OT basis',()=>{
 const log=projectTimeTrackerLog({value:state,directory,userId:viewer,moduleRole:'Employee',sharedRead:true});
 const manual=log.rows.find(r=>r.id==='m1');
 const normal=log.rows.find(r=>r.id==='n1');
 assert.equal(manual.manualEntry.addedByName,'Lucky Ampalayohan');
 assert.match(manual.clockOutBasis,/approved overtime/);
 assert.equal(normal.manualEntry,null);

 const html=renderTimeTrackerLog({records:log.rows,scope:'AUTHORIZED_WORKSPACE_TEAM',now,filters:{period:'all'}});
 assert.match(html,/class="tt-log-manual-badge"[^>]*>Manual · Lucky Ampalayohan</);
 assert.equal((html.match(/tt-log-manual-badge/g)||[]).length,1,'only the manual log is badged');

 const dialog=renderTimeTrackerLog({records:log.rows,scope:'AUTHORIZED_WORKSPACE_TEAM',now,filters:{period:'all'},expandedRecordIds:['m1']});
 assert.match(dialog,/<h4>Manual attendance entry<\/h4>/);
 assert.match(dialog,/Added by Lucky Ampalayohan \(System Admin\)/);
 assert.match(dialog,/Sir Dale does not have APSYNTRA CRM Access in his phone yet/);
 assert.match(dialog,/tt-record-chip-accent">Manual entry</);
});

test('manual entry text is escaped',()=>{
 const evil={...state,records:[{...state.records[0],manualEntry:{addedByName:'<img src=x onerror=alert(1)>',reason:'<script>alert(1)</script>'}}]};
 const log=projectTimeTrackerLog({value:evil,directory,userId:viewer,moduleRole:'Employee',sharedRead:true});
 const html=renderTimeTrackerLog({records:log.rows,scope:'AUTHORIZED_WORKSPACE_TEAM',now,filters:{period:'all'},expandedRecordIds:['m1']});
 assert.doesNotMatch(html,/<img src=x|<script>alert/);
 assert.match(html,/&lt;script&gt;/);
});

test('a definite server rejection keeps the manual attendance form usable',()=>{
 assert.equal(manualAttendanceDefinitelyRejected({status:409,code:'PT409'}),true,'duplicate date');
 assert.equal(manualAttendanceDefinitelyRejected({status:400,code:'22023'}),true,'invalid input');
 assert.equal(manualAttendanceDefinitelyRejected({status:403,code:'42501'}),true,'permission');
 assert.equal(manualAttendanceDefinitelyRejected({status:409,code:'40001'}),false,'revision conflict needs a refresh');
 assert.equal(manualAttendanceDefinitelyRejected({status:0,code:'REQUEST_TIMEOUT'}),false,'timeout is uncertain');
 assert.equal(manualAttendanceDefinitelyRejected({status:503,code:'PGRST'}),false);
 assert.equal(manualAttendanceDefinitelyRejected(new Error('network')),false);
});

test('the save message reports approved OT added to the new log',()=>{
 assert.equal(manualAttendanceOvertimeNote({}),'');
 assert.equal(manualAttendanceOvertimeNote({overtimeApplied:[{minutes:120},{minutes:30}]}),
  ' Approved overtime added: 2h 30m (2 requests).');
 assert.equal(manualAttendanceOvertimeNote({overtimeApplied:[{minutes:45}],overtimeSkipped:[{minutes:60}]}),
  ' Approved overtime added: 45m (1 request). 1 approved OT request was not added; review it in OT.');
});

test('migration adds attribution, applies approved OT and exposes it in the shared read',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261208050000_cp_tt_manual_entry_attribution_and_ot.sql',import.meta.url),'utf8');
 assert.match(sql,/CREATE FUNCTION private\.tt_manual_entry_meta/);
 assert.match(sql,/CREATE FUNCTION private\.tt_manual_attendance_apply_approved_ot/);
 assert.match(sql,/q\.status='Approved' AND q\.ot_policy IN \('duration-v1','manual-duration-v1'\)/);
 assert.match(sql,/private\.tt_ot_attendance_adjust\(p_ws,p_board,p_actor,p_owner,r\.id,r\.ot_date,\s*r\.duration_minutes,p_record_id,'grant',false\)/);
 assert.match(sql,/EXCEPTION WHEN OTHERS THEN/);
 assert.match(sql,/''manualEntry'',CASE WHEN jsonb_typeof/);
 assert.doesNotMatch(sql.slice(sql.indexOf('2. Shared read')),/'addedBy',r\.value/,'the shared read never exposes the adder id');
});
