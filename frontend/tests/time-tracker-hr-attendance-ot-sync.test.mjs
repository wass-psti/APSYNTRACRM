import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TimeTrackerNativeClient,projectOwnAttendance,timeTrackerAdminRecordedToday,
 TT_ATTENDANCE_MANAGER_ROLES} from '../time-tracker-native.js';
import {renderTimeTrackerNative} from '../time-tracker-ui.js';
import {renderTimeTrackerAdminEditor,buildTimeTrackerAdminPatch} from '../time-tracker-record-management.js';
import {projectTimeTrackerLog} from '../time-tracker-history.js';

// CP-TT-OT-UI-02: the screen opens on "Filed today"; these tests inspect every request.
const {renderTimeTrackerOvertime:renderOvertimeScreen}=await import('../time-tracker-overtime.js');
const renderAll=(opts={})=>renderOvertimeScreen({...opts,filters:{status:'All',...(opts.filters||{})}});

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
 const node=()=>({hidden:false,style:{},textContent:'',dataset:{}});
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
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'8','#p-minutes':'1'}),'p'),481);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'12','#p-minutes':'0'}),'p'),720);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'12','#p-minutes':'1'}),'p'),721);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'20','#p-minutes':'0'}),'p'),1200);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'20','#p-minutes':'1'}),'p'),null);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'0','#p-minutes':'1'}),'p'),1);
 assert.equal(ot.timeTrackerOtFormMinutes(form({'#p-hours':'1','#p-minutes':'60'}),'p'),null);
 assert.equal(ot.validateOvertimeRequestEdit({durationMinutes:390,reason:'Corrected overtime reason'}).valid,true);
 assert.equal(ot.validateOvertimeRequestEdit({durationMinutes:390,reason:'short'}).valid,false);
 const base={id:'r1',name:'Darril',date:'2026-12-02',status:'Approved',durationMinutes:240,task:'Original reason text',
  decidedAt:'2026-12-02T10:00:00Z',canEditDecision:true};
 const access={otContractActive:true,durationOtContractActive:true};
 const html=renderAll({requests:[{...base,canEditRequest:true,canDeleteRequest:true}],access,
  now:new Date('2026-12-03T04:00:00Z')});
 assert.match(html,/data-action="tt-ot-edit-request"/);
 assert.match(html,/data-action="tt-ot-delete"/);
 assert.match(html,/>Change decision</);
 const none=renderAll({requests:[base],access,now:new Date('2026-12-03T04:00:00Z')});
 assert.doesNotMatch(none,/tt-ot-edit-request|tt-ot-delete/);
 const modal=renderAll({requests:[{...base,canEditRequest:true}],access,modalOpen:'edit',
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

test('OT picker lists live employees and interns; intern filing goes to the intern RPC',async()=>{
 const ot=await import('../time-tracker-overtime.js');
 const intern='70000000-0000-4000-8000-000000000007';
 const access={manualOtManager:true,otContractActive:true,durationOtContractActive:true,
  overviewDirectory:[{id:employee,status:'active',display_name:'Darril Humonong'}],
  ojtInterns:[{id:intern,name:'Ana Intern'}]};
 const roster=ot.timeTrackerOtManualRoster(access);
 assert.deepEqual(roster.map(r=>[r.id,r.label]),[['ojt:'+intern,'Ana Intern (OJT)'],[employee,'Darril Humonong']]);
 const html=renderAll({requests:[],access,modalOpen:'manual',now:new Date('2026-12-03T04:00:00Z')});
 assert.match(html,/<option value="ojt:70000000-0000-4000-8000-000000000007">Ana Intern \(OJT\)<\/option>/);
 assert.match(html,/System Admin \/ HR/);
 const noLog=renderAll({requests:[{id:'x',name:'Ana Intern',date:'2026-12-03',status:'Submitted',
  durationMinutes:60,task:'Inventory count after hours',attendanceFound:false,canReviewOt:true}],access,now:new Date('2026-12-03T04:00:00Z')});
 assert.match(noLog,/class="tt-ot-no-log"[^>]*>No log found</);
 assert.match(noLog,/data-action="tt-ot-approve"/);
 const native=readFileSync('frontend/time-tracker-native.js','utf8');
 assert.match(native,/rpc\('timetracker_ojt_file_ot_admin',\{\s*p_board_id:boardId,p_intern_id:internId,p_date:form\.date,/);
});

test('bell notifications render pending OT and leave and open their pages',async()=>{
 const n=await import('../time-tracker-notifications.js');
 const scope={userId:actor,workspaceId:workspace,boardId:board};
 const model=n.projectTimeTrackerNotifications({contract:'tt-notifications-1',actorId:actor,workspaceId:workspace,
  boardId:board,otEnabled:true,leaveEnabled:true,otPending:2,leavePending:1,items:[
   {kind:'ot',view:'ot',id:'r1',name:'Darril Humonong',date:'2026-12-03',minutes:390,at:'2026-12-03T09:00:00Z'},
   {kind:'ot',view:'ot',id:'ojt:r2',name:'Ana Intern (OJT)',date:'2026-12-03',minutes:30,at:'2026-12-03T08:00:00Z'},
   {kind:'leave',view:'leave',id:'l1',name:'Edmundo Rosal',date:'2026-12-21',endDate:'2026-12-23',days:3,at:'2026-12-03T10:00:00Z'}]},scope);
 assert.equal(n.timeTrackerNotificationBadge(model),'3');
 const html=n.renderTimeTrackerNotifications(model,new Date('2026-12-03T10:30:00Z'));
 assert.match(html,/<strong>2<\/strong> pending OT/);
 assert.match(html,/<strong>1<\/strong> pending leave/);
 assert.match(html,/data-tt-notification-view="ot" data-tt-notification-id="r1"/);
 assert.match(html,/Overtime request · 6h 30m/);
 assert.match(html,/data-tt-notification-view="leave"/);
 assert.match(html,/Leave request · 3 days · Dec 21 – Dec 23/);
 assert.throws(()=>n.projectTimeTrackerNotifications({contract:'tt-notifications-1',actorId:'other',workspaceId:workspace,boardId:board,items:[]},scope));
 const sysAdmin=n.projectTimeTrackerNotifications({contract:'tt-notifications-1',actorId:actor,workspaceId:workspace,
  boardId:board,otEnabled:true,leaveEnabled:false,otPending:0,leavePending:0,items:[]},scope);
 assert.equal(n.timeTrackerNotificationBadge(sysAdmin),'');
 assert.doesNotMatch(n.renderTimeTrackerNotifications(sysAdmin),/pending leave/);
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/db\.rpc\('timetracker_notifications',\{p_board_id:ttNotifyBoardId\}\)/);
 assert.match(app,/state\.ttView=pendingTimeTrackerView\|\|readTimeTrackerViewPreference/);
});

test('migration: interns without a log, HR filing, notification recipients',()=>{
 const sql=readFileSync('supabase/migrations/20261203170000_cp_tt_ot_interns_hr_notifications.sql','utf8');
 assert.match(sql,/ALTER COLUMN record_id DROP NOT NULL/);
 assert.match(sql,/CHECK \(minutes BETWEEN 1 AND 480\)/);
 assert.match(sql,/r\.record_id IS NULL AND r\.ot_date=\(a\.clock_in_at AT TIME ZONE 'Asia\/Manila'\)::date/);
 assert.match(sql,/IF a\.id IS NULL THEN RETURN; END IF;/);
 assert.match(sql,/v_ot:=COALESCE\(v_role IN \('HR','System Admin'\),false\)/);
 assert.match(sql,/v_leave:=COALESCE\(v_role='HR',false\)/);
 assert.match(sql,/''attendanceFound'',EXISTS/);
 assert.match(sql,/IN \(''System Admin'',''HR''\)/);
 for(const m of sql.matchAll(/old:='((?:[^']|'')*)'/g))assert.doesNotMatch(m[1],/\n/);
});

test('intern OT edit and delete use the intern RPCs and verify receipts',async()=>{
 const admin='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',workspace='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const board='cccccccc-cccc-4ccc-8ccc-cccccccccccc',internReq='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const calls=[];
 const auth={userId:admin,isSignedIn:true,getVerifiedUser:async()=>({id:admin})};
 const api={
  context:async()=>({user_id:admin,workspace_id:workspace,profile:{status:'active',platform_role:'admin_general_manager'}}),
  rpc:async(name,args)=>{
   calls.push([name,args]);
   if(name==='timetracker_ojt_edit_ot')return {id:'ojt:'+internReq,status:'Approved',durationMinutes:args.p_minutes,editedBy:admin};
   if(name==='timetracker_ojt_delete_ot')return {id:'ojt:'+internReq,previousStatus:'Approved',status:'Withdrawn',deletedBy:admin};
   throw Error('Unexpected RPC '+name);
  }
 };
 const client=new TimeTrackerNativeClient({auth,api});
 client.snapshot=async()=>({access:{otContractActive:true,userId:admin,workspaceId:workspace,boardId:board},
  otRequests:[{id:'ojt:'+internReq,status:'Approved',canEditRequest:true,canDeleteRequest:true}]});
 const edited=await client.editOvertimeRequest(board,'ojt:'+internReq,{durationMinutes:75,reason:'Updated intern overtime reason'});
 assert.equal(edited.durationMinutes,75);
 assert.deepEqual(calls.at(-1),['timetracker_ojt_edit_ot',{p_board_id:board,p_request_id:internReq,
  p_expected_status:'Approved',p_minutes:75,p_reason:'Updated intern overtime reason'}]);
 const removed=await client.deleteOvertimeRequest(board,'ojt:'+internReq);
 assert.equal(removed.previousStatus,'Approved');
 assert.deepEqual(calls.at(-1),['timetracker_ojt_delete_ot',{p_board_id:board,p_request_id:internReq,p_expected_status:'Approved'}]);
 client.snapshot=async()=>({access:{otContractActive:true,userId:admin,workspaceId:workspace,boardId:board},
  otRequests:[{id:'ojt:'+internReq,status:'Approved',canEditRequest:false,canDeleteRequest:false}]});
 await assert.rejects(client.deleteOvertimeRequest(board,'ojt:'+internReq),/can no longer be deleted/);
});

test('intern OT rows expose edit/delete to reviewers in the migration',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261203180000_cp_tt_ojt_ot_edit_delete.sql',import.meta.url),'utf8');
 assert.match(sql,/'canEditRequest'',review, ''canDeleteRequest'',review/);
 assert.match(sql,/CREATE FUNCTION public\.timetracker_ojt_edit_ot\(/);
 assert.match(sql,/CREATE FUNCTION public\.timetracker_ojt_delete_ot\(/);
 assert.match(sql,/IF NOT private\.tt_ojt_ot_manager\(ws\)/);
});

test('OT row actions open from one More actions menu, with accessible labels (CP-TT-OT-ROW-MENU-01)',async()=>{
 const {renderTimeTrackerOvertime}=await import('../time-tracker-overtime.js');
 const html=renderAll({
  requests:[{id:'r1',ownerId:'cloud:u1',name:'Ana Cruz',date:'2026-11-02',task:'Month-end close',
   status:'Submitted',durationMinutes:90,canReviewOt:true,canEditRequest:true,canDeleteRequest:true}],
  access:{otContractActive:true,durationOtContractActive:true,manualOtManager:true},now:Date.parse('2026-11-03T02:00:00Z')});
 for(const [action,label] of [['tt-ot-approve','Approve'],['tt-ot-reject','Reject'],['tt-ot-edit-request','Edit'],['tt-ot-delete','Delete']]){
  const button=html.match(new RegExp('<button[^>]*data-action="'+action+'"[^>]*>(.*?)</button>'));
  assert.ok(button,action+' rendered');
  assert.match(button[0],new RegExp('aria-label="'+label+' · Ana Cruz"'));
  assert.match(button[1],/<svg[^>]*aria-hidden="true"/);
  assert.match(button[0],/role="menuitem"/);
  assert.match(button[1],new RegExp('<span>'+label+'</span>$'));
 }
 // One trigger per row; every action sits inside its menu panel.
 assert.equal((html.match(/<details class="tt-ot-row-menu">/g)||[]).length,1);
 assert.match(html,/<summary class="tt-ot-row-menu-trigger" aria-label="More actions · Ana Cruz" title="More actions"><svg/);
 const panel=html.slice(html.indexOf('class="tt-ot-row-menu-panel"'),html.indexOf('</details>'));
 for(const action of ['tt-ot-approve','tt-ot-reject','tt-ot-edit-request','tt-ot-delete'])assert.match(panel,new RegExp('data-action="'+action+'"'));
 assert.doesNotMatch(html,/tt-ot-icon-button|tt-ot-review-actions/);
 // A row the user may not act on gets no menu at all.
 const none=renderAll({requests:[{id:'r2',ownerId:'cloud:u2',name:'Ben Ong',date:'2026-11-02',task:'Close',status:'Approved',durationMinutes:60}],
  access:{otContractActive:true,durationOtContractActive:true},now:Date.parse('2026-11-03T02:00:00Z')});
 assert.doesNotMatch(none,/tt-ot-row-menu/);
 const {readFileSync:read}=await import('node:fs');
 const dropdowns=read(new URL('../dropdown-experience.js',import.meta.url),'utf8');
 assert.match(dropdowns,/'\.tt-ot-row-menu'/);assert.match(dropdowns,/':scope > \.tt-ot-row-menu-panel'/);
});

test('every signed page except Clock gets one title in the shared title font',()=>{
 const ui=readFileSync(new URL('../time-tracker-ui.js',import.meta.url),'utf8');
 assert.match(ui,/const pageTitle=verified&&selected!=='clock'/);
 for(const title of ['Overview','Employees','Attendance Log','Overtime','Leave Manager','Reports','Calendar','My Hours','Monitor'])
  assert.match(ui,new RegExp("'"+title+"'"));
 const css=readFileSync(new URL('../apps/TimeTracker/time-tracker-reference-shell.css',import.meta.url),'utf8');
 assert.match(css,/\.tt-page-title \{[^}]*color: var\(--tt-shell-title, #0b1a3a\); text-align: left; font-family: var\(--aps-font-heading\)/);
});
