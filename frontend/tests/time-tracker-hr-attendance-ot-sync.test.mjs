import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TimeTrackerNativeClient,projectOwnAttendance,timeTrackerAdminRecordedToday,
 TT_ATTENDANCE_MANAGER_ROLES} from '../time-tracker-native.js';
import {renderTimeTrackerNative} from '../time-tracker-ui.js';
import {renderTimeTrackerAdminEditor,buildTimeTrackerAdminPatch} from '../time-tracker-record-management.js';
import {projectTimeTrackerLog} from '../time-tracker-history.js';

const actor='00000000-0000-4000-8000-000000000003';
const employee='00000000-0000-4000-8000-000000000004';
const workspace='00000000-0000-4000-8000-000000000001';
const board='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
const recordId='00000000-0000-4000-8000-000000000020';
const completed={id:recordId,ownerId:`cloud:${employee}`,ownerName:'Test Employee',
 clockIn:{timestamp:'2026-11-16T00:00:00.000Z',location:'Office-Base Duty',department:'Engineering',
  geo:{status:'not_captured',source:'admin-manual-clockin',recordedBy:actor}},
 clockOut:{timestamp:'2026-11-16T10:00:00.000Z',location:'Office-Base Duty',department:'Engineering',
  automatic:true,reason:'nine_hour_threshold_grace_expired',geo:{status:'not_captured',source:'server-auto-clockout'}}};

function setup(role){
 const calls=[];
 const auth={userId:actor,isSignedIn:true,async getVerifiedUser(){return {id:actor};}};
 const api={
  async context(){return {user_id:actor,workspace_id:workspace,profile:{status:'active',platform_role:'member'}};},
  async nativeApplicationBoardContext(moduleId){return {contract:'native-app-board-v1',moduleId,userId:actor,
   workspaceId:workspace,role,board:{id:board,workspace_id:workspace,name:'TimeTracker Attendance',status:'active'}};},
  async rpc(name,args){
   calls.push({name,args});
   if(name==='list_module_directory')return [
    {id:actor,status:'active',display_name:'Test HR',module_role:role},
    {id:employee,status:'active',display_name:'Test Employee',module_role:'Employee'}];
   if(name==='timetracker_attendance_admin_create_capability')return {contract:'tt-admin-attendance-capability-3',
    actorId:actor,workspaceId:workspace,boardId:board,activeReady:true,historicalReady:true,schedulerMode:'active'};
   if(name==='timetracker_attendance_admin_mutate')return {mode:'COMMITTED',contract:'tt-attendance-admin-1',
    actorId:actor,workspaceId:workspace,boardId:board,action:args.p_action,recordIds:args.p_record_ids,
    changedCount:args.p_record_ids.length,deletedCount:0,revision:args.p_expected_revision+1,
    committedAt:'2026-11-16T11:00:00.000Z'};
   throw new Error(`Unexpected RPC ${name}`);
  }
 };
 return {client:new TimeTrackerNativeClient({auth,api}),calls};
}

test('System Admin and HR are the attendance managers who may add logs on an employee’s behalf',async()=>{
 assert.deepEqual([...TT_ATTENDANCE_MANAGER_ROLES],['System Admin','HR']);
 const {client}=setup('HR');
 const capability=await client.manualClockInCapability(board);
 assert.equal(capability.historicalReady,true);
 await assert.rejects(setup('Employee').client.manualClockInCapability(board),/System Admin or HR/);
});

test('HR corrects one log’s location, time-in and time-out but cannot delete, bulk edit or reassign',async()=>{
 const {client,calls}=setup('HR');
 const receipt=await client.mutateAttendanceRecords(board,{action:'edit',recordIds:[recordId],
  patch:{location:'Local Field Works',clockInAt:'2026-11-16T00:30:00.000Z',clockOutAt:'2026-11-16T09:30:00.000Z'},
  expectedRevision:7});
 assert.equal(receipt.revision,8);
 assert.equal(calls.at(-1).name,'timetracker_attendance_admin_mutate');
 await assert.rejects(client.mutateAttendanceRecords(board,{action:'delete',recordIds:[recordId],expectedRevision:7}),/HR may only correct/);
 await assert.rejects(client.mutateAttendanceRecords(board,{action:'edit',recordIds:[recordId],
  patch:{employeeId:actor},expectedRevision:7}),/HR may only correct/);
 await assert.rejects(client.mutateAttendanceRecords(board,{action:'edit',recordIds:[recordId],
  patch:{creditedMsOverride:1},expectedRevision:7}),/HR may only correct/);
});

test('an admin-recorded log for today blocks the employee’s own clock-in',()=>{
 const value={version:1,records:[{...completed,ownerId:`cloud:${actor}`}]};
 const rows=projectOwnAttendance(value,actor);
 assert.equal(rows[0].adminRecorded,true);
 const now=new Date('2026-11-16T11:00:00.000Z');
 assert.equal(timeTrackerAdminRecordedToday(rows,now)?.id,recordId);
 assert.equal(timeTrackerAdminRecordedToday(rows,new Date('2026-11-17T01:00:00.000Z')),null);
 const html=renderTimeTrackerNative({view:'clock',now,
  result:{status:'VERIFIED_READ',records:rows,active:null,
   access:{userId:actor,workspaceId:workspace,boardId:board,moduleRole:'Employee',
    attendanceWritesAccepted:true,employeeDepartment:'Engineering'}}});
 assert.match(html,/data-tt-admin-logged/);
 assert.match(html,/already recorded your attendance for today/);
 assert.match(html,/name="tt-action" value="clock-in" disabled/);
});

test('HR correction editor offers location, clock-in and clock-out only',()=>{
 const editor={mode:'single',timeOnly:true,correctionFields:['location','clockInAt','clockOutAt'],records:[completed]};
 const html=renderTimeTrackerAdminEditor({editor,timeOnly:true});
 assert.match(html,/SYSTEM ADMIN \/ HR · LOG CORRECTION/);
 assert.match(html,/name="location"/);
 assert.match(html,/name="clockInDate"/);
 assert.match(html,/name="clockOutDate"/);
 assert.doesNotMatch(html,/name="employeeId"|name="durationMode"|clockInGeolatitude/);
 const itEditor=renderTimeTrackerAdminEditor({editor:{...editor,correctionFields:['clockInAt','clockOutAt']},timeOnly:true});
 assert.doesNotMatch(itEditor,/name="location"/);
 const form=new FormData();
 form.set('location','Local Field Works');
 form.set('clockInDate','2026-11-16');form.set('clockInAt','08:00 AM');
 form.set('clockOutDate','2026-11-16');form.set('clockOutAt','06:00 PM');
 assert.deepEqual(Object.keys(buildTimeTrackerAdminPatch(form,{record:completed}).patch),['location']);
});

test('logs extended by approved overtime are labelled in the Log',()=>{
 const log=projectTimeTrackerLog({userId:actor,moduleRole:'HR',
  directory:[{id:actor,status:'active'},{id:employee,status:'active',display_name:'Test Employee'}],
  value:{version:1,records:[{...completed,overtimeAdjustments:{x:{minutes:180}}}]}});
 assert.match(log.rows[0].clockOutBasis,/\+ approved overtime$/);
});

test('signed migrations remove the OT cutoff and synchronize attendance',()=>{
 const ot=readFileSync('supabase/migrations/20261203130000_cp_tt_ot_no_cutoff_attendance_sync.sql','utf8');
 assert.match(ot,/p_date<v_today-30 OR p_date>v_today\+7/);
 assert.doesNotMatch(ot.split('CREATE OR REPLACE FUNCTION public.timetracker_ot_decide_duration')[1].split('$f$;')[0],/Approval cutoff passed|regular cutoff passed/);
 assert.match(ot,/ORDER BY \(r->'clockOut' IS NULL OR r->'clockOut'='null'::jsonb\) DESC/);
 assert.match(ot,/'grant',true\)/);
 assert.match(ot,/v_req\.status='Approved' AND p_decision='Rejected'/);
 assert.match(ot,/'revoke',false\)/);
 assert.match(ot,/replace\(d,old,'AND r\.submitted_at<=r\.decided_at'\)/);
 const hr=readFileSync('supabase/migrations/20261203140000_cp_tt_hr_attendance_admin_and_corrections.sql','utf8');
 assert.match(hr,/IN \('System Admin','HR'\)/);
 assert.match(hr,/TT_ADMIN_ATTENDANCE_EXISTS/);
 assert.match(hr,/k NOT IN \('location','clockInAt','clockOutAt'\)/);
 assert.match(hr,/IF p_attendance_day > \(v_now AT TIME ZONE 'Asia\/Manila'\)::date/);
 assert.match(hr,/jsonb_typeof\(p_record->'clockOut'\) IS DISTINCT FROM 'object'/);
});

test('changing the Add Log date resets the session status to that date’s default',async()=>{
 const {syncManualAttendanceForm}=await import('../apps/TimeTracker/time-tracker-manual-attendance-ui.js');
 const node=()=>({hidden:false,style:{},textContent:''});
 const option=()=>({disabled:false});
 const options={active:option(),completed:option()};
 const field=value=>({value,disabled:false,required:false,min:'',max:'',dataset:{},setCustomValidity(){}});
 const elements={date:field('2026-11-26'),status:{value:'active',querySelector:s=>options[/"(\w+)"/.exec(s)[1]]},
  clockOutMode:field('standard'),clockOutDate:field(''),clockOutTime:field(''),
  location:field('Office-Base Duty'),workNote:field('')};
 elements.date.dataset.previousDate='2026-11-26';
 const parts={};
 const form={elements,querySelector:s=>parts[s]||(parts[s]=node())};
 globalThis.FormData=class{constructor(){}get(k){return elements[k]?.value??(k==='employee'?'':null);}};
 const now=new Date('2026-11-26T04:00:00Z');
 elements.date.value='2026-11-25';syncManualAttendanceForm(form,now);
 assert.equal(elements.status.value,'completed');
 elements.clockOutMode.value='actual';syncManualAttendanceForm(form,now);
 assert.equal(elements.status.value,'completed');
 elements.date.value='2026-11-26';syncManualAttendanceForm(form,now);
 assert.equal(elements.status.value,'active');
 elements.status.value='completed';syncManualAttendanceForm(form,now);
 assert.equal(elements.status.value,'completed','today keeps an explicit Completed choice');
});

test('administrative OT filing has no cutoff and extends active logs once approved',()=>{
 const sql=readFileSync('supabase/migrations/20261203150000_cp_tt_admin_ot_no_cutoff.sql','utf8');
 assert.match(sql,/' IF p_date IS NULL OR p_date>v_today\+7'/);
 assert.match(sql,/ot_policy IN \(''duration-v1'',''manual-duration-v1''\)/);
 assert.match(sql,/r\.ot_policy='manual-duration-v1' AND r\.status='Approved'/);
 assert.match(sql,/'grant'',true\);/);
});

test('TimeTracker OT/attendance migrations never match multi-line source text (CRLF-safe on Windows)',()=>{
 for(const f of ['20261203130000_cp_tt_ot_no_cutoff_attendance_sync.sql',
  '20261203140000_cp_tt_hr_attendance_admin_and_corrections.sql','20261203150000_cp_tt_admin_ot_no_cutoff.sql']){
  const sql=readFileSync('supabase/migrations/'+f,'utf8');
  for(const m of sql.matchAll(/old:=\$(o|old)\$([\s\S]*?)\$\1\$/g))assert.doesNotMatch(m[2],/\n/,f);
  for(const m of sql.matchAll(/old:='((?:[^']|'')*)'/g))assert.doesNotMatch(m[1],/\n/,f);
 }
 const ot=readFileSync('supabase/migrations/20261203130000_cp_tt_ot_no_cutoff_attendance_sync.sql','utf8');
 const interval=ot.split('CREATE OR REPLACE FUNCTION public.timetracker_ot_submit_interval')[1].split('$f$;')[0];
 assert.doesNotMatch(interval,/File OT before the regular shift ends|Ambiguous attendance/);
 assert.match(interval,/tt_ot_interval_conflicts/);
});

test('OT requests: exact minutes, edit by filer/admin and delete by System Admin/HR',async()=>{
 const ot=await import('../time-tracker-overtime.js');
 const form=vals=>({querySelector:s=>({value:vals[s]??''})});
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'6','#p-minutes':'30'}),'p'),390);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'8','#p-minutes':'0'}),'p'),480);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'8','#p-minutes':'1'}),'p'),null);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'0','#p-minutes':'1'}),'p'),1);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'1','#p-minutes':'60'}),'p'),null);
 assert.equal(ot.validateOvertimeRequestEdit({durationMinutes:390,reason:'Corrected overtime reason'}).valid,true);
 assert.equal(ot.validateOvertimeRequestEdit({durationMinutes:390,reason:'short'}).valid,false);
 const base={id:'r1',name:'Darril',date:'2026-12-02',status:'Approved',durationMinutes:240,task:'Original reason text',
  decidedAt:'2026-12-02T10:00:00Z',canEditDecision:true};
 const access={otContractActive:true,durationOtContractActive:true};
 const html=ot.renderTimeTrackerOvertime({requests:[{...base,canEditRequest:true,canDeleteRequest:true}],access,
  now:new Date('2026-12-03T04:00:00Z')});
 assert.match(html,/data-action="tt-ot-edit-request"/);
 assert.match(html,/data-action="tt-ot-delete"/);
 assert.match(html,/>Change decision</);
 const none=ot.renderTimeTrackerOvertime({requests:[base],access,now:new Date('2026-12-03T04:00:00Z')});
 assert.doesNotMatch(none,/tt-ot-edit-request|tt-ot-delete/);
 const modal=ot.renderTimeTrackerOvertime({requests:[{...base,canEditRequest:true}],access,modalOpen:'edit',
  form:{requestId:'r1',durationMinutes:390,reason:'Corrected overtime reason'},now:new Date('2026-12-03T04:00:00Z')});
 assert.match(modal,/id="tt-ot-edit-form" data-request-id="r1"/);
 assert.match(modal,/id="tt-ot-edit-duration-hours"[^>]*value="6"/);
 assert.match(modal,/id="tt-ot-edit-duration-minutes"[^>]*value="30"/);
 assert.match(modal,/Corrected overtime reason/);
 assert.match(modal,/previous overtime is removed and the new overtime is applied/);
 const sql=readFileSync('supabase/migrations/20261203160000_cp_tt_ot_edit_delete_exact_minutes.sql','utf8');
 assert.match(sql,/CHECK \(duration_minutes BETWEEN 1 AND 480\)/);
 assert.match(sql,/v_req\.status='Submitted' AND v_req\.submitted_by=v_actor/);
 assert.match(sql,/'revoke',false\);[\s\S]*UPDATE public\.timetracker_ot_requests SET duration_minutes=p_duration_minutes[\s\S]*'grant',true\);/);
 assert.match(sql,/SET status='Withdrawn',decided_by=v_actor/);
 assert.match(sql,/'edited','deleted'/);
 for(const m of sql.matchAll(/old:='((?:[^']|'')*)'/g))assert.doesNotMatch(m[1],/\n/);
});
