import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timeTrackerOtWeek,timeTrackerOtWeekOffsetForDate,overtimeDurationMinutes,
 validateOvertimeDraft,validateDurationOvertimeDraft,validateManualOvertimeDraft,
 validateManualDurationOvertimeDraft,validatePlacedEmployeeOvertimeDraft,validatePlacedManualOvertimeDraft,timeTrackerOtPlacement,canPlaceHistoricalOvertime,validateHistoricalOvertimePlacement,timeTrackerOtMetrics,
 renderTimeTrackerOvertime,timeTrackerOtDurationLabel,updateTimeTrackerOvertimePreview,
 updateTimeTrackerManualOtPreview,timeTrackerOtExistingSummary,TT_OT_WRITES_ACCEPTED,
 validateTimeTrackerOtRange,timeTrackerOtPeriod,TT_OT_MAX_REQUEST_MINUTES}
 from '../time-tracker-overtime.js';
import {TimeTrackerNativeClient} from '../time-tracker-native.js';

// CP-TT-OT-UI-02: the screen opens on "Filed today"; these tests inspect every request.
const {renderTimeTrackerOvertime:renderOvertimeScreen}=await import('../time-tracker-overtime.js');
const renderAll=(opts={})=>renderOvertimeScreen({...opts,filters:{status:'All',...(opts.filters||{})}});

const now=new Date('2026-11-02T08:00:00Z');
const admin='a1208d7e-8d27-4f77-947a-9c6fcd742ed0';
const worker='ed2ef1bc-50ea-4eea-8b83-2d6ec8434797';
const workspace='00000000-0000-4000-8000-000000000001';
const board='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
const rows=[
 {id:'one',ownerId:'cloud:'+worker,name:'Worker One',date:'2026-11-02',
  status:'Submitted',start:'18:00',end:'20:00',otPolicy:'legacy-range',canReviewOt:false,durationMinutes:120,
  task:'Emergency preparation and review'},
 {id:'two',ownerId:'cloud:'+worker,name:'Worker One',date:'2026-11-02',
  status:'Approved',start:'18:00',end:'20:00',otPolicy:'legacy-range',canReviewOt:false,durationMinutes:120,
  task:'Additional site inspection'}
];
test('Philippine Time week boundaries and offset navigation',()=>{
 const week=timeTrackerOtWeek(0,now);
 assert.equal(week.start,'2026-11-01');
 assert.equal(week.end,'2026-11-07');
 assert.equal(timeTrackerOtWeek(-1,now).start,'2026-10-25');
 assert.throws(()=>timeTrackerOtWeek(5201,now),/Invalid OT week/);
 assert.ok(timeTrackerOtWeekOffsetForDate('2025-01-01',now)<0);
});
test('duration and reason enforce same-day maximum six-hour contract',()=>{
 assert.equal(overtimeDurationMinutes('18:00','20:00'),120);
 assert.equal(overtimeDurationMinutes('18:00','01:00'),null);
 assert.equal(overtimeDurationMinutes('22:00','02:00'),240);
 assert.equal(overtimeDurationMinutes('08:00','15:00'),null);
 assert.equal(overtimeDurationMinutes('25:00','26:00'),null);
 assert.equal(validateOvertimeDraft({date:'2026-11-02',start:'18:00',
  end:'20:00',reason:'Necessary emergency maintenance work'},now).valid,true);
 assert.equal(validateOvertimeDraft({date:'2026-11-02',start:'18:00',
  end:'20:00',reason:'too short'},now).valid,false);
});
test('manual OT has no cutoff: past dates, today and the next 7 days, duration only',()=>{
 const directory=[{id:worker,status:'active',display_name:'Worker One'}];
 const past={employeeId:worker,date:'2026-11-01',durationMinutes:120,
  reason:'Emergency preparation overtime entered by an administrator'};
 assert.equal(validateManualDurationOvertimeDraft(past,directory,now).valid,true);
 assert.equal(validateManualDurationOvertimeDraft({...past,date:'2026-11-02'},directory,now).valid,true,
  'an administrator can file overtime for today');
 assert.equal(validateManualDurationOvertimeDraft({...past,date:'2026-11-09'},directory,now).valid,true);
 assert.equal(validateManualDurationOvertimeDraft({...past,date:'2026-11-10'},directory,now).valid,false);
 for(const durationMinutes of [0,1201,30.5,'180'])
  assert.equal(validateManualDurationOvertimeDraft({...past,durationMinutes},directory,now).valid,false);
 for(const durationMinutes of [1,45,390,480,720,1200])
  assert.equal(validateManualDurationOvertimeDraft({...past,durationMinutes},directory,now).valid,true);
 assert.equal(validateManualDurationOvertimeDraft({...past,employeeId:'not-in-directory'},directory,now).valid,false);
 const manualHtml=renderAll({requests:[],access:{manualOtManager:true,
  otContractActive:true,durationOtContractActive:true,overviewDirectory:directory},
  now,modalOpen:'manual'});
 assert.match(manualHtml,/id="tt-ot-manual-date" type="date" required max="2026-11-09"/);
 assert.match(manualHtml,/Any past Philippine work date, today, or up to 7 days ahead/);
 assert.match(manualHtml,/id="tt-ot-manual-duration-hours" name="durationHours" type="number" inputmode="numeric" min="0" max="20" step="1" required/);
 assert.match(manualHtml,/id="tt-ot-manual-duration-minutes" name="durationMinutes" type="number" inputmode="numeric" min="0" max="59" step="1"/);
 assert.match(manualHtml,/Worker One/);
 assert.doesNotMatch(manualHtml,/tt-ot-manual-start|tt-ot-manual-end|Overtime starts|Overtime ends/);
});
test('metrics reflect actual authorized rows and not screenshot demo numbers',()=>{
 const m=timeTrackerOtMetrics(rows,{status:'All'},now);
 assert.equal(m.all.length,2);
 assert.equal(m.submitted,1);
 assert.equal(m.approved,1);
 assert.equal(m.approvedMinutes,120);
 assert.equal(m.approvalRate,100);
 assert.equal(m.visible.length,2);
 assert.equal(timeTrackerOtMetrics(rows,{status:'Approved'},now).visible.length,1);
 assert.equal(timeTrackerOtMetrics(rows,{status:'All',search:'not in OT'},now).visible.length,0);
});
test('staged duration-only modal remains read-only until the signed duration contract is active',()=>{
 const employee=renderAll({
  requests:rows,access:{bootstrapApprover:false,otContractActive:true,durationOtContractActive:false},
  modalOpen:true,now});
 assert.match(employee,/id="tt-ot-duration-hours"/);
 assert.doesNotMatch(employee,/tt-ot-start|tt-ot-end|Overtime starts|Overtime ends/);
 assert.match(employee,/type="submit" disabled/);
 assert.doesNotMatch(employee,/data-action="tt-ot-approve"/);
 const bootstrap=renderAll({
  requests:[{...rows[0],canReviewOt:true}],
  access:{bootstrapApprover:true,otContractActive:true,durationOtContractActive:true},modalOpen:true,now});
 assert.match(bootstrap,/data-action="tt-ot-approve"/);
 assert.match(bootstrap,/aria-label="Approve · [^"]+"[^>]*>.*?Approve<\/span><\/button>/);
 assert.doesNotMatch(bootstrap,/type="submit" disabled/);
 assert.equal(TT_OT_WRITES_ACCEPTED,true);
});
function setup({role='System Admin',snapshot=null,rpcHandlers={},platformRole=role==='Employee'?'employee':'admin_general_manager'}={}){
 const auth={userId:admin,getVerifiedUser:async()=>({id:admin})};
 const api={
  context:async()=>({user_id:admin,workspace_id:workspace,
   profile:{status:'active',platform_role:platformRole}}),
  nativeApplicationBoardContext:async moduleId=>({
   contract:'native-app-board-v1',moduleId,userId:admin,workspaceId:workspace,role,
   board:{id:board,workspace_id:workspace,name:'TimeTracker Attendance',status:'active',
    description:'[APSYNTRA:MODULE:timetracker:v1]',archived_at:null,trashed_at:null}
  }),
  board:async()=>({board:{id:board,name:'TimeTracker Attendance',workspace_id:workspace}}),
  allowed:async()=>true,
  rpc:async(name,args)=>{
   if(Object.hasOwn(rpcHandlers,name))return typeof rpcHandlers[name]==='function'?rpcHandlers[name](args):rpcHandlers[name];
   if(name==='has_module_access')return true;
   if(name==='list_module_directory')return [
    {id:admin,status:'active',module_role:role,display_name:'Administrator'},
    {id:worker,status:'active',module_role:'Employee',display_name:'Worker One'}];
   if(name==='list_module_state'||name==='timetracker_native_state_pair_v1')return [];
   if(name==='timetracker_ot_snapshot'){
    if(snapshot===null)throw Error('PGRST202: Could not find the function');
    return snapshot;
   }
   throw Error('Unexpected RPC '+name);
  }
 };
 return new TimeTrackerNativeClient({auth,api});
}
test('duration-only OT controls activate only with the signed duration contract',()=>{
 const user=renderAll({requests:rows,
  access:{bootstrapApprover:false,otContractActive:true,durationOtContractActive:true},
  modalOpen:true,now});
 assert.doesNotMatch(user,/type="submit" disabled/);
 assert.match(user,/id="tt-ot-duration-hours"/);
 assert.doesNotMatch(user,/data-action="tt-ot-approve"/);
 const bootstrap=renderAll({requests:[{...rows[0],canReviewOt:true}],
  access:{bootstrapApprover:true,otContractActive:true,durationOtContractActive:true},
  modalOpen:true,now});
 assert.match(bootstrap,/data-action="tt-ot-approve"/);
 assert.doesNotMatch(bootstrap,/data-action="tt-ot-approve"[^>]* disabled/);
 const absent=renderAll({requests:rows,
  access:{bootstrapApprover:true,otContractActive:true,durationOtContractActive:false},
  modalOpen:true,now});
 assert.match(absent,/type="submit" disabled/);
});
test('signed OT snapshot accepts workspace-authorized HR, System Admin and bootstrap scopes',async()=>{
 const reviewRows=[{...rows[0],canReviewOt:true}];
 const valid={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,manualOtManager:false,
  durationOtContract:'tt-duration-ot-1',durationOtHrApprover:true,durationOtApprover:true,rows:reviewRows};
 const hr=await setup({role:'HR',snapshot:valid}).snapshot(board);
 assert.equal(hr.otRequests.length,1);
 assert.equal(hr.access.durationOtApprover,true);
 assert.equal(hr.otRequests[0].canReviewOt,true);
 const systemAdmin=await setup({role:'System Admin',snapshot:{...valid,durationOtHrApprover:false}}).snapshot(board);
 assert.equal(systemAdmin.access.durationOtApprover,true);
 assert.equal(systemAdmin.otRequests[0].canReviewOt,true);
 const bootstrap=await setup({role:'System Admin',snapshot:{...valid,bootstrapApprover:true,
  durationOtApprover:false,durationOtHrApprover:false}}).snapshot(board);
 assert.equal(bootstrap.access.bootstrapApprover,true);
 assert.equal(bootstrap.otRequests.length,1);
 await assert.rejects(()=>setup({role:'Employee',snapshot:valid}).snapshot(board),
  /approver role does not match/);
 await assert.rejects(()=>setup({role:'HR',snapshot:{...valid,workspaceId:
  '00000000-0000-4000-8000-000000000002'}}).snapshot(board),/mismatch/);
 await assert.rejects(()=>setup({role:'Employee',snapshot:{...valid,durationOtApprover:false}}).snapshot(board),
  /Team OT access is not authorized/);
});
test('filing-only System Admin can load the team OT roster without gaining decision controls',async()=>{
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,manualOtManager:true,
  durationOtContract:'tt-duration-ot-1',durationOtApprover:false,
  durationOtHrApprover:false,departmentOtApprover:false,otSelfApprover:false,
  rows:[{...rows[0],canReviewOt:false,canReviewDuration:false,canEditDecision:false}],
  ojtInterns:[{id:'00000000-0000-4000-8000-000000000009',name:'Intern One'}],
  ojtOvertime:[]};
 const result=await setup({role:'System Admin',snapshot}).snapshot(board);
 assert.equal(result.access.manualOtManager,true);
 assert.equal(result.access.durationOtApprover,false);
 assert.equal(result.otRequests.length,1);
 assert.equal(result.otRequests[0].canReviewOt,false);
 assert.equal(result.access.ojtInterns.length,1);
 const html=renderAll({requests:result.otRequests,access:result.access,now});
 assert.match(html,/tt-ot-manual-open/);
 assert.doesNotMatch(html,/data-action="tt-ot-(approve|reject|edit)"/);
});
test('Employee-role department head retains signed peer review capabilities without broad attendance scope',async()=>{
 const request={...rows[0],id:'50000000-0000-4000-8000-000000000001',canReviewOt:true,
  canReviewDuration:true,otPolicy:'duration-v1'};
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,manualOtManager:false,
  durationOtContract:'tt-duration-ot-1',durationOtApprover:true,
  durationOtHrApprover:false,departmentOtApprover:true,otSelfApprover:true,
  otApprovalDepartments:['Engineering'],rows:[request]};
 const result=await setup({role:'Employee',snapshot}).snapshot(board);
 assert.equal(result.access.overviewDirectory.length,1);
 assert.equal(result.access.otDirectory.length,2);
 assert.equal(result.otRequests.length,1);
 assert.equal(result.otRequests[0].canReviewOt,true);
 assert.match(renderAll({requests:result.otRequests,access:result.access,now}),/data-action="tt-ot-approve"/);
});
test('IT Administrator filing-only roster remains separate from decision capability',async()=>{
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,manualOtManager:true,
  durationOtContract:'tt-duration-ot-1',durationOtApprover:false,
  departmentOtApprover:false,rows:[{...rows[0],canReviewOt:false}]};
 const result=await setup({role:'IT Administrator',platformRole:'employee',snapshot}).snapshot(board);
 assert.equal(result.access.manualOtManager,true);
 assert.equal(result.access.durationOtApprover,false);
 const html=renderAll({requests:result.otRequests,access:result.access,modalOpen:'manual',now});
 assert.match(html,/Worker One/);
 assert.doesNotMatch(html,/data-action="tt-ot-approve"/);
});
test('legacy signed OT snapshots remain readable before the manual-OT migration is activated',async()=>{
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'OWN_OT_ONLY',bootstrapApprover:false,rows:[]};
 const result=await setup({role:'Employee',snapshot}).snapshot(board);
 assert.equal(result.access.otContractActive,true);
 assert.equal(result.access.manualOtManager,false);
 assert.deepEqual(result.otRequests,[]);
});

test('System Admin sees hours-only manual OT controls and review actions only for signed pending requests',()=>{
 const manualRow={...rows[0],id:'manual-row',submissionSource:'manual_admin',
  otPolicy:'manual-duration-v1',canReviewOt:true,submittedBy:admin,submittedByName:'Administrator'};
 const regularRow={...rows[0],id:'regular-row',submissionSource:'employee',
  otPolicy:'duration-v1',canReviewOt:false};
 const access={userId:admin,moduleRole:'System Admin',manualOtManager:true,
  otContractActive:true,durationOtContractActive:true,overviewDirectory:[
   {id:admin,status:'active',display_name:'Administrator'},
   {id:worker,status:'active',display_name:'Worker One'}]};
 const html=renderAll({requests:[manualRow,regularRow],access,now,modalOpen:'manual'});
 assert.match(html,/File Overtime/);
 assert.match(html,/tt-ot-manual-employee/);
 assert.match(html,/ADMINISTRATIVE ENTRY/);
 assert.match(html,/Manual Entry/);
 assert.match(html,/tt-ot-reference-filer"><small>Filed by<\/small><span>Administrator<\/span>/);
 assert.match(html,/id="tt-ot-manual-duration-hours"/);
 assert.doesNotMatch(html,/tt-ot-manual-start|tt-ot-manual-end|Overtime starts|Overtime ends/);
 assert.equal((html.match(/data-action="tt-ot-approve"/g)||[]).length,1);
 const platformAdmin=renderAll({requests:[],access:{
  ...access,moduleRole:'Employee',manualOtManager:true},now,modalOpen:'manual'});
 assert.match(platformAdmin,/tt-ot-manual-form/);
 const employee=renderAll({requests:[{...manualRow,canReviewOt:false}],
  access:{userId:worker,moduleRole:'Employee',manualOtManager:false,otContractActive:true},now});
 assert.match(employee,/File Overtime/);
 assert.doesNotMatch(employee,/tt-ot-manual-open/);
 assert.match(employee,/Worker One/);
 assert.doesNotMatch(employee,/tt-ot-manual-form/);
 assert.doesNotMatch(employee,/data-action="tt-ot-approve"/);
});
test('signed manual duration OT RPC verifies employee owner and administrator submitter',async()=>{
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'OWN_OT_ONLY',bootstrapApprover:false,manualOtManager:true,
  durationOtContract:'tt-duration-ot-1',durationOtApprover:true,rows:[]};
 const receipt={id:'50000000-0000-4000-8000-000000000001',workspaceId:workspace,
  ownerId:'cloud:'+worker,submittedBy:admin,submissionSource:'manual_admin',
  status:'Submitted',otPolicy:'manual-duration-v1',durationMinutes:120};
 let rpcArgs=null;
 const client=setup({role:'System Admin',snapshot,rpcHandlers:{
  timetracker_ot_submit_manual_duration:args=>(rpcArgs=args,receipt)
 }});
 const result=await client.submitManualOvertime(board,{
  employeeId:worker,date:'2025-11-02',durationMinutes:120,
  reason:'Emergency preparation overtime entered by an administrator'
 });
 assert.equal(result.id,receipt.id);
 assert.equal(rpcArgs.p_owner_id,worker);
 assert.equal(rpcArgs.p_date,'2025-11-02');
 assert.equal(rpcArgs.p_duration_minutes,120);
 assert.equal('p_start' in rpcArgs,false);
 assert.equal('p_end' in rpcArgs,false);
 await assert.rejects(()=>setup({role:'Employee',snapshot:{...snapshot,
  scope:'OWN_OT_ONLY',manualOtManager:false,durationOtApprover:false}}).submitManualOvertime(board,{
   employeeId:worker,date:'2025-11-02',durationMinutes:120,
   reason:'Emergency preparation overtime entered by an administrator'
  }),/manual duration OT submission is unavailable/);
});
test('manual OT ignores legacy clock-time values and always submits requested duration',async()=>{
 const draft={employeeId:worker,date:'2026-11-01',start:'22:00',end:'02:00',durationMinutes:240,
  reason:'Completed overnight maintenance and service completion'};
 const receipt={id:'50000000-0000-4000-8000-000000000005',workspaceId:workspace,
  ownerId:'cloud:'+worker,submittedBy:admin,submissionSource:'manual_admin',
  status:'Submitted',otPolicy:'manual-duration-v1',durationMinutes:240};
 let rpcArgs=null;
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'OWN_OT_ONLY',bootstrapApprover:false,manualOtManager:true,
  durationOtContract:'tt-duration-ot-1',durationOtApprover:true,rows:[]};
 const client=setup({role:'System Admin',snapshot,rpcHandlers:{
  timetracker_ot_submit_manual_duration:args=>(rpcArgs=args,receipt)
 }});
 const result=await client.submitManualOvertime(board,draft);
 assert.equal(result.id,receipt.id);
 assert.deepEqual(rpcArgs,{p_board_id:board,p_owner_id:worker,p_date:'2026-11-01',
  p_duration_minutes:240,p_reason:draft.reason});
});
test('System Admin may decide employee duration and manual duration OT without self-review',async()=>{
 const manual={...rows[0],id:'50000000-0000-4000-8000-000000000002',
  date:'2025-11-02',submissionSource:'manual_admin',otPolicy:'manual-duration-v1',
  canReviewOt:true};
 const duration={...rows[0],id:'50000000-0000-4000-8000-000000000003',
  date:'2025-11-02',submissionSource:'employee',otPolicy:'duration-v1',canReviewOt:true};
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,manualOtManager:true,
  durationOtContract:'tt-duration-ot-1',durationOtApprover:true,rows:[manual,duration]};
 const client=setup({role:'System Admin',snapshot,rpcHandlers:{
  timetracker_ot_decide_manual_duration:{id:manual.id,workspaceId:workspace,status:'Approved',
   decidedBy:admin,submissionSource:'manual_admin',otPolicy:'manual-duration-v1'},
  timetracker_ot_decide_duration:{id:duration.id,workspaceId:workspace,status:'Approved',
   decidedBy:admin,otPolicy:'duration-v1'}
 }});
 assert.equal((await client.decideOvertime(board,manual.id,'Approved')).status,'Approved');
 assert.equal((await client.decideOvertime(board,duration.id,'Approved')).status,'Approved');
 const own={...duration,id:'50000000-0000-4000-8000-000000000004',
  ownerId:'cloud:'+admin,canReviewOt:false};
 const ownClient=setup({role:'System Admin',snapshot:{...snapshot,rows:[own]}});
 await assert.rejects(()=>ownClient.decideOvertime(board,own.id,'Approved'),
  /target is unavailable or outside the signed review scope/);
});
test('SQL server contract is staged and enforces bootstrap decision gate and audit',()=>{
 const sql=readFileSync('sql/cp-tt-ot01-staged-bootstrap-approval.sql','utf8');
 assert.match(sql,/STAGED ONLY/);
 assert.match(sql,/public\.apsyntra_role_is_bootstrap\(\)/);
 assert.match(sql,/public\.timetracker_ot_require_scope/);
 assert.doesNotMatch(sql,/Self-approval is not permitted/);
 assert.match(sql,/FORCE ROW LEVEL SECURITY/);
 assert.match(sql,/OT audit is immutable/);
 const migration=readFileSync('supabase/migrations/20261123160000_cp_tt_manual_ot_01_manual_submission_and_scoped_review.sql','utf8');
 assert.match(migration,/timetracker_ot_submit_manual/);
 assert.match(migration,/manualOtManager/);
 assert.doesNotMatch(migration,/UPDATE public\.timetracker_ot_requests\s+SET\s+submitted_by/);
 assert.doesNotMatch(migration,/submitted_by SET NOT NULL/);
 assert.match(migration,/v_source='manual_admin'/);
 const historyMigration=readFileSync('supabase/migrations/20261123170000_cp_tt_hr_ot_all_user_log_01.sql','utf8');
 assert.match(historyMigration,/LEFT JOIN public\.workspace_members wm/);
 assert.match(historyMigration,/r\.submission_source='manual_admin'/);
 assert.match(historyMigration,/timetracker_ot_realtime_broadcast_change/);
 assert.match(historyMigration,/realtime\.send/);
 assert.match(historyMigration,/board-change/);
 assert.match(historyMigration,/OT_'\|\|TG_OP/);
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/tt-ot-open/);
 assert.match(app,/tt-ot-current/);
 assert.match(app,/tt-ot-manual-form/);
 assert.match(app,/tt-ot-range-form/);
 assert.match(app,/TT_OT_WRITES_ACCEPTED/);
 assert.match(app,/case 'tt-ot-manual-more'/);
 assert.match(app,/ttOtManualVisibleCount/);
});

test('overtime search retains same-status request nodes for immediate query broadening',()=>{
 const m=timeTrackerOtMetrics(rows,{status:'Submitted',search:'emergency'},now);
 assert.equal(m.visible.length,1);
 assert.equal(m.statusRows.length,1);
 const html=renderAll({requests:rows,filters:{status:'Submitted',search:'emergency'},now});
 assert.match(html,/data-search-text="worker one emergency preparation and review 2026-11-02"/);
 assert.match(html,/data-tt-ot-empty hidden/);
});

test('bootstrap self review forward migration preserves System Admin scope and audit',()=>{
 const sql=readFileSync('supabase/migrations/20261123180000_cp_tt_bootstrap_ot_self_review_01.sql','utf8');
 assert.match(sql,/IF v_owner=v_actor AND NOT v_bootstrap THEN/);
 assert.match(sql,/v_bootstrap OR r\.submission_source='manual_admin'/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/FOR UPDATE/);
 assert.match(sql,/status='Submitted'/);
 assert.match(sql,/timetracker_ot_audit/);
 assert.match(sql,/v_source='manual_admin'/);
 assert.match(sql,/decided_at=clock_timestamp\(\)/);
 assert.doesNotMatch(sql,/gradient descent|backpropagation|training loop/i);
});

test('Bootstrap receives self-review controls for every OT policy while System Admin self-review stays denied',()=>{
 const selfRows=[
  {...rows[0],id:'50000000-0000-4000-8000-000000000041',ownerId:'cloud:'+admin,
   otPolicy:'legacy-range',submissionSource:'employee',canReviewOt:true},
  {...rows[0],id:'50000000-0000-4000-8000-000000000042',ownerId:'cloud:'+admin,
   otPolicy:'duration-v1',submissionSource:'employee',canReviewOt:true,canReviewDuration:true},
  {...rows[0],id:'50000000-0000-4000-8000-000000000043',ownerId:'cloud:'+admin,
   otPolicy:'manual-duration-v1',submissionSource:'manual_admin',canReviewOt:true,canReviewDuration:true}
 ];
 const bootstrap=renderAll({requests:selfRows,
  access:{userId:admin,bootstrapApprover:true,otContractActive:true},now});
 assert.equal((bootstrap.match(/data-action="tt-ot-approve"/g)||[]).length,3);
 assert.equal((bootstrap.match(/data-action="tt-ot-reject"/g)||[]).length,3);
 const manual={...selfRows[2],canReviewOt:false};
 const systemAdmin=renderAll({requests:[manual],
  access:{userId:admin,moduleRole:'System Admin',manualOtManager:true,bootstrapApprover:false,otContractActive:true},now});
 assert.doesNotMatch(systemAdmin,/data-action="tt-ot-approve"/);
 assert.doesNotMatch(systemAdmin,/data-action="tt-ot-reject"/);
});

test('signed bootstrap client decides own legacy, duration and manual-duration OT',async()=>{
 const selfRows=[
  {...rows[0],id:'50000000-0000-4000-8000-000000000042',ownerId:'cloud:'+admin,
   otPolicy:'legacy-range',submissionSource:'employee',canReviewOt:true},
  {...rows[0],id:'50000000-0000-4000-8000-000000000043',ownerId:'cloud:'+admin,
   otPolicy:'duration-v1',submissionSource:'employee',canReviewOt:true,canReviewDuration:true},
  {...rows[0],id:'50000000-0000-4000-8000-000000000044',ownerId:'cloud:'+admin,
   otPolicy:'manual-duration-v1',submissionSource:'manual_admin',canReviewOt:true,canReviewDuration:true}
 ];
 const former={...rows[0],id:'50000000-0000-4000-8000-000000000045',
  ownerId:'cloud:50000000-0000-4000-8000-000000000099',canReviewOt:true};
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:true,manualOtManager:false,rows:[...selfRows,former]};
 const calls=[];
 const receipt=(name,args,extra={})=>{
  calls.push({name,args});
  return {id:args.p_request_id,workspaceId:workspace,status:args.p_decision,
   decidedBy:admin,...extra};
 };
 const client=setup({snapshot,rpcHandlers:{
  timetracker_ot_decide:args=>receipt('timetracker_ot_decide',args,{submissionSource:'employee'}),
  timetracker_ot_decide_duration:args=>receipt('timetracker_ot_decide_duration',args,
   {submissionSource:'employee',otPolicy:'duration-v1'}),
  timetracker_ot_decide_manual_duration:args=>receipt('timetracker_ot_decide_manual_duration',args,
   {submissionSource:'manual_admin',otPolicy:'manual-duration-v1'})
 }});
 const initial=await client.snapshot(board);
 assert.equal(initial.otRequests.length,4,'signed team OT must not depend on active employee directory');
 for(const request of selfRows){
  for(const decision of ['Approved','Rejected']){
   const result=await client.decideOvertime(board,request.id,decision);
   assert.equal(result.status,decision);
   assert.equal(calls.at(-1).args.p_request_id,request.id);
   const expected=request.otPolicy==='duration-v1'?'timetracker_ot_decide_duration':
    request.otPolicy==='manual-duration-v1'?'timetracker_ot_decide_manual_duration':'timetracker_ot_decide';
   assert.equal(calls.at(-1).name,expected);
  }
 }
});


test('employee OT filing collects date, requested hours and reason only',()=>{
 const html=renderAll({
  requests:rows,access:{bootstrapApprover:false,otContractActive:true,durationOtContractActive:true},
  modalOpen:true,now
 });
 assert.match(html,/id="tt-ot-date"/);
 assert.match(html,/id="tt-ot-duration-hours"/);
 assert.match(html,/id="tt-ot-duration-hours"[^>]*min="0" max="20" step="1"/);
 assert.match(html,/id="tt-ot-duration-minutes"[^>]*min="0" max="59" step="1"/);
 assert.match(html,/min="2026-10-03"/);
 assert.match(html,/max="2026-11-09"/);
 assert.match(html,/You can file before, during or after your shift/);
 assert.doesNotMatch(html,/tt-ot-start|tt-ot-end|Overtime starts|Overtime ends/);
 assert.match(html,/data-tt-ot-duration-progress/);
 assert.match(html,/authorized OT approval queue for your department head, HR, or Admin review/);
 assert.match(html,/maxlength="500"/);
 assert.match(html,/Provide at least 10 characters/);
});
test('OT duration preview updates hours, progress, reason count and inline validity',()=>{
 const control=value=>({
  value,textContent:'',validationMessage:'',attributes:{},
  setAttribute(name,next){this.attributes[name]=next;},
  removeAttribute(name){delete this.attributes[name];},
  setCustomValidity(message){this.validationMessage=message;}
 });
 const nodes={
  '#tt-ot-duration-hours':control('2'),
  '#tt-ot-reason':control('Emergency maintenance work'),
  '[data-tt-ot-duration-value]':control(''),
  '[data-tt-ot-duration-progress]':control(''),
  '[data-tt-ot-duration-message]':control(''),
  '[data-tt-ot-reason-count]':control('')
 };
 const form={id:'tt-ot-form',querySelector:selector=>nodes[selector]||null};
 assert.equal(updateTimeTrackerOvertimePreview(form),true);
 assert.equal(nodes['[data-tt-ot-duration-value]'].textContent,'2 hr 00 min');
 assert.equal(nodes['[data-tt-ot-duration-progress]'].value,120);
 assert.equal(nodes['[data-tt-ot-duration-message]'].textContent,
  '18 hr 00 min remaining within the 20-hour maximum.');
 assert.equal(nodes['[data-tt-ot-reason-count]'].textContent,'26 / 500');
 assert.equal(nodes['#tt-ot-duration-hours'].validationMessage,'');
 assert.equal(nodes['#tt-ot-reason'].validationMessage,'');
 nodes['#tt-ot-duration-hours'].value='1.25';
 nodes['#tt-ot-duration-minutes']=control('');
 nodes['#tt-ot-reason'].value='Short';
 updateTimeTrackerOvertimePreview(form);
 assert.equal(nodes['[data-tt-ot-duration-value]'].textContent,'—');
 assert.equal(nodes['[data-tt-ot-duration-progress]'].value,0);
 assert.match(nodes['#tt-ot-duration-hours'].validationMessage,/1 minute to 20 hours/);
 assert.match(nodes['#tt-ot-reason'].validationMessage,/at least 10 characters/);
 assert.equal(nodes['[data-tt-ot-reason-count]'].textContent,'5 / 500');
});
test('OT duration labels remain readable and bounded by the twenty-hour rule',()=>{
 assert.equal(timeTrackerOtDurationLabel(30),'30 min');
 assert.equal(timeTrackerOtDurationLabel(120),'2 hr 00 min');
 assert.equal(timeTrackerOtDurationLabel(390),'6 hr 30 min');
 assert.equal(timeTrackerOtDurationLabel(480),'8 hr 00 min');
 assert.equal(timeTrackerOtDurationLabel(720),'12 hr 00 min');
 assert.equal(timeTrackerOtDurationLabel(1200),'20 hr 00 min');
 assert.equal(timeTrackerOtDurationLabel(1201),'—');
 assert.equal(updateTimeTrackerOvertimePreview({id:'other-form'}),false);
});

test('employee OT modal wiring captures edits, preserves retry drafts and manages focus',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/const overtimeForm=event\.target\.closest\?\.\('#tt-ot-form'\)/);
 assert.match(app,/state\.ttOtDraft=\{\s*date:overtimeForm\.querySelector\('#tt-ot-date'\)/);
 assert.doesNotMatch(app,/start:overtimeForm\.querySelector\('#tt-ot-start'\)|end:overtimeForm\.querySelector\('#tt-ot-end'\)/);
 assert.match(app,/timeTrackerOtFormMinutes\(overtimeForm,'tt-ot-duration'\)/);
 assert.match(app,/updateTimeTrackerOvertimePreview\(overtimeForm,state\.ttAttendance\?\.otRequests/);
 assert.match(app,/state\.ttOtDraft=\{\.\.\.draft\};\s*state\.ttBusy=true;render\(\)/);
 assert.match(app,/\.catch\(notice\)\.finally\(\(\)=>\{\s*state\.ttBusy=false;render\(\)/);
 assert.match(app,/if\(state\.ttOtModalOpen\)root\.querySelector\('#tt-ot-date'\)/);
 assert.match(app,/data-tt-ot-backdrop/);
 assert.match(app,/const overtimeDialog=root\.querySelector\('\.tt-ot-modal'\)/);
});

test('duration OT has no shift-end cutoff: past 30 days through next 7 days, exact minutes up to 20 hours',()=>{
 const valid={date:'2026-11-02',durationMinutes:180,reason:'Additional planned inspection work'};
 assert.equal(validateDurationOvertimeDraft(valid,now).durationMinutes,180);
 assert.equal(validateDurationOvertimeDraft({...valid,durationMinutes:30},now).valid,true);
 assert.equal(validateDurationOvertimeDraft({...valid,date:'2026-11-01'},now).valid,true);
 assert.equal(validateDurationOvertimeDraft({...valid,date:'2026-10-03'},now).valid,true);
 for(const durationMinutes of [1,29,390,480,720,1200])
  assert.equal(validateDurationOvertimeDraft({...valid,durationMinutes},now).valid,true);
  for(const change of [{date:'2026-11-10'},{date:'2026-10-02'},
  {durationMinutes:0},{durationMinutes:1201},{durationMinutes:30.5},{durationMinutes:'180'}]){
  assert.equal(validateDurationOvertimeDraft({...valid,...change},now).valid,false);
 }
});

test('duration-only overtime preserves the selected Philippine work date across midnight',()=>{
 const yesterday='2026-11-01',today='2026-11-02';
 const reason='Overnight maintenance and service completion';
 const employee=validateDurationOvertimeDraft({date:today,durationMinutes:240,reason},now);
 assert.equal(employee.valid,true);
 assert.equal(employee.date,today);
 assert.equal(employee.durationMinutes,240);
 assert.equal(employee.startAt,undefined);
 assert.equal(employee.endAt,undefined);
 assert.equal(validateDurationOvertimeDraft({date:yesterday,durationMinutes:240,reason},now).valid,true);
 const directory=[{id:worker,status:'active'}];
 const manual=validateManualDurationOvertimeDraft({
  employeeId:worker,date:yesterday,durationMinutes:240,reason
 },directory,now);
 assert.equal(manual.valid,true);
 assert.equal(manual.date,yesterday);
 assert.equal(manual.employeeId,worker);
 assert.equal(manual.durationMinutes,240);
});
test('employee submission sends the selected date and requested duration to the signed duration RPC',async()=>{
 const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'OWN_OT_ONLY',bootstrapApprover:false,durationOtContract:'tt-duration-ot-1',
  durationOtHrApprover:false,rows:[]};
 const argsSeen={};
 const receipt={id:'50000000-0000-4000-8000-000000000051',workspaceId:workspace,
  ownerId:'cloud:'+admin,status:'Submitted',otPolicy:'duration-v1',durationMinutes:240};
 const client=setup({role:'Employee',snapshot,rpcHandlers:{
  timetracker_ot_submit_duration:args=>(Object.assign(argsSeen,args),receipt)
 }});
 await client.submitOvertime(board,{date:today,durationMinutes:240,
  reason:'Overnight maintenance and service completion'});
 assert.deepEqual(argsSeen,{p_board_id:board,p_date:today,p_duration_minutes:240,
  p_reason:'Overnight maintenance and service completion'});
});

test('administrative filing sends the selected date and requested duration to the manual duration RPC',async()=>{
 const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const yesterday=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,manualOtManager:true,
  durationOtContract:'tt-duration-ot-1',durationOtApprover:true,durationOtHrApprover:false,rows:[]};
 const argsSeen={};
 const receipt={id:'50000000-0000-4000-8000-000000000052',workspaceId:workspace,
  ownerId:'cloud:'+worker,submittedBy:admin,submissionSource:'manual_admin',
  status:'Submitted',otPolicy:'manual-duration-v1',durationMinutes:240};
 const client=setup({role:'System Admin',snapshot,rpcHandlers:{
  timetracker_ot_submit_manual_duration:args=>(Object.assign(argsSeen,args),receipt)
 }});
 await client.submitManualOvertime(board,{employeeId:worker,date:yesterday,durationMinutes:240,
  reason:'Overnight maintenance and service completion'});
 assert.deepEqual(argsSeen,{p_board_id:board,p_owner_id:worker,p_date:yesterday,
  p_duration_minutes:240,p_reason:'Overnight maintenance and service completion'});
});

test('signed duration contract renders hours-only filing and HR/System Admin review controls',()=>{
 const durationRow={...rows[0],otPolicy:'duration-v1',canReviewOt:true,canReviewDuration:true};
 const access={moduleRole:'HR',userId:admin,durationOtContractActive:true,
  durationOtApprover:true,durationOtHrApprover:true,otContractActive:true};
 const html=renderAll({requests:[durationRow],access,modalOpen:true,now});
 assert.match(html,/id="tt-ot-duration-hours"/);
 assert.match(html,/id="tt-ot-duration-hours"[^>]*min="0" max="20" step="1"/);
 assert.match(html,/id="tt-ot-duration-hours"[^>]*value=""/);
 assert.doesNotMatch(html,/tt-ot-start|tt-ot-end|Overtime starts|Overtime ends/);
 assert.match(html,/data-action="tt-ot-approve"/);
 const systemAdmin=renderAll({requests:[durationRow],access:{
  ...access,moduleRole:'System Admin',durationOtApprover:true,durationOtHrApprover:false},now});
 assert.match(systemAdmin,/data-action="tt-ot-approve"/);
 const employee=renderAll({requests:[{...durationRow,canReviewOt:false}],
  access:{...access,userId:worker,moduleRole:'Employee',durationOtApprover:false,durationOtHrApprover:false},now});
 assert.doesNotMatch(employee,/data-action="tt-ot-approve"/);
});
test('duration form converts hour selections to exact payroll minutes',()=>{
 const control=value=>({value,textContent:'',attributes:{},
  setAttribute(name,next){this.attributes[name]=next;},
  removeAttribute(name){delete this.attributes[name];},
  setCustomValidity(message){this.validationMessage=message;}});
 const nodes={
  '#tt-ot-duration-hours':control('3'),
  '#tt-ot-reason':control('Additional engineering work'),
  '[data-tt-ot-duration-value]':control(''),
  '[data-tt-ot-duration-progress]':control(''),
  '[data-tt-ot-duration-message]':control(''),
  '[data-tt-ot-reason-count]':control('')
 };
 const form={id:'tt-ot-form',querySelector:selector=>nodes[selector]||null};
 assert.equal(updateTimeTrackerOvertimePreview(form),true);
 assert.equal(nodes['[data-tt-ot-duration-value]'].textContent,'3 hr 00 min');
 assert.equal(nodes['[data-tt-ot-duration-progress]'].value,180);
 assert.equal(nodes['[data-tt-ot-duration-message]'].textContent,
  '17 hr 00 min remaining within the 20-hour maximum.');
 nodes['#tt-ot-duration-minutes']=control('45');
 updateTimeTrackerOvertimePreview(form);
 assert.equal(nodes['[data-tt-ot-duration-value]'].textContent,'3 hr 45 min');
 assert.equal(nodes['[data-tt-ot-duration-progress]'].value,225);
 nodes['#tt-ot-duration-hours'].value='0.25';
 updateTimeTrackerOvertimePreview(form);
 assert.equal(nodes['[data-tt-ot-duration-value]'].textContent,'—');
 assert.equal(nodes['[data-tt-ot-duration-progress]'].value,0);
 assert.match(nodes['[data-tt-ot-duration-message]'].textContent,/1 minute to 20 hours/);
});
test('duration OT uses signed employee identity and never transmits start/end',async()=>{
 const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'OWN_OT_ONLY',bootstrapApprover:false,durationOtContract:'tt-duration-ot-1',
  durationOtHrApprover:false,rows:[]};
 let args;
 const receipt={id:'50000000-0000-4000-8000-000000000001',workspaceId:workspace,
  ownerId:'cloud:'+admin,status:'Submitted',otPolicy:'duration-v1',durationMinutes:180};
 const client=setup({role:'Employee',snapshot,rpcHandlers:{
  timetracker_ot_submit_duration:payload=>(args=payload,receipt)}});
 await client.submitOvertime(board,{date:today,durationMinutes:180,reason:'Additional planned inspection work'});
 assert.deepEqual(args,{p_board_id:board,p_date:today,p_duration_minutes:180, p_reason:'Additional planned inspection work'});
});
test('HR and System Admin signed scopes see and review employee OT requests',async()=>{
 const durationRow={...rows[0],id:'50000000-0000-4000-8000-000000000003',
  otPolicy:'duration-v1',canReviewOt:true,canReviewDuration:true};
 const ownRow={...durationRow,id:'50000000-0000-4000-8000-000000000004',
  ownerId:'cloud:'+admin,canReviewOt:false,canReviewDuration:false};
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,durationOtContract:'tt-duration-ot-1',
  durationOtHrApprover:true,durationOtApprover:true,rows:[durationRow,ownRow]};
 const client=setup({role:'HR',snapshot,rpcHandlers:{
  timetracker_ot_decide_duration:{id:durationRow.id,workspaceId:workspace,status:'Approved',
   decidedBy:admin,otPolicy:'duration-v1'}
 }});
 const read=await client.snapshot(board);
 assert.equal(read.access.durationOtApprover,true);
 assert.equal(read.access.durationOtHrApprover,true);
 assert.equal(read.otRequests.length,2);
 assert.equal(read.otRequests.find(row=>row.id===durationRow.id).canReviewOt,true);
 assert.equal(read.otRequests.find(row=>row.id===ownRow.id).canReviewOt,false);
 assert.equal((await client.decideOvertime(board,durationRow.id,'Approved')).status,'Approved');
 const systemAdmin=await setup({role:'System Admin',snapshot:{
  ...snapshot,durationOtHrApprover:false}}).snapshot(board);
 assert.equal(systemAdmin.access.durationOtApprover,true);
 assert.equal(systemAdmin.otRequests.find(row=>row.id===durationRow.id).canReviewOt,true);
 await assert.rejects(()=>setup({role:'Employee',snapshot}).snapshot(board),
  /approver role does not match/);
});
test('OT table displays requested hours and never exposes legacy clock ranges',()=>{
 const pending={...rows[0],id:'duration-pending',otPolicy:'duration-v1',
  durationMinutes:180,start:'',end:'',status:'Submitted',canReviewOt:true};
 const approved={...rows[1],id:'duration-approved',otPolicy:'duration-v1',
  durationMinutes:180,start:'',end:'',attendanceRecordId:'record-1',
  attendanceCredit:{actualMinutes:150,payableMinutes:120}};
 const durationHtml=renderAll({
  requests:[pending,approved],access:{otContractActive:true,durationOtContractActive:true},now
 });
 assert.match(durationHtml,/<span>Requested<\/span>/);
 assert.match(durationHtml,/>Final OT</);
 assert.match(durationHtml,/3h/);
 assert.doesNotMatch(durationHtml,/Requested OT|06:00 PM|08:00 PM|payable/);
 const legacyHtml=renderAll({
  requests:rows,access:{otContractActive:true,durationOtContractActive:true},now
 });
 assert.match(legacyHtml,/2h/);
 assert.doesNotMatch(legacyHtml,/06:00 PM|08:00 PM|18:00|20:00/);
});
test('manual duration preview updates hours without clock-time controls',()=>{
 const control=value=>({value,textContent:'',setCustomValidity(message){this.validationMessage=message;}});
 const nodes={
  '#tt-ot-manual-duration-hours':control('1'),
  '#tt-ot-manual-duration-minutes':control('30'),
  '[data-tt-ot-manual-duration]':control('')
 };
 const form={id:'tt-ot-manual-form',querySelector:selector=>nodes[selector]||null};
 assert.equal(updateTimeTrackerManualOtPreview(form),true);
 assert.equal(nodes['[data-tt-ot-manual-duration]'].textContent,'1h 30m');
 assert.equal(nodes['#tt-ot-manual-duration-hours'].validationMessage,'');
 assert.equal(updateTimeTrackerManualOtPreview({id:'other'}),false);
});

test('OT Edit is available only for signed finalized decisions, with no redundant View button',()=>{
 const decidedAt='2026-11-02T02:00:00.123456+00:00';
 const access={otContractActive:true};
 for(const status of ['Approved','Rejected']){
  const row={...rows[1],status,decidedAt,canEditDecision:true};
  const html=renderAll({requests:[row],access,now});
  assert.match(html,/data-action="tt-ot-edit"/);
  assert.match(html,/<span>Filed by<\/span><span>Approved \/ Rejected by<\/span>/);assert.doesNotMatch(html,/<summary>View<\/summary>/);
  assert.doesNotMatch(html,/data-action="tt-ot-approve"/);
  assert.doesNotMatch(renderAll({requests:[{...row,canEditDecision:false}],access,now}),/data-action="tt-ot-edit"/);
  assert.doesNotMatch(renderAll({requests:[row],access:{otContractActive:false},now}),/data-action="tt-ot-edit"/);
 }
 assert.doesNotMatch(renderAll({requests:[{...rows[0],decidedAt,canEditDecision:true}],access,now}),/data-action="tt-ot-edit"/);
});

test('signed OT correction passes exact previous decision and verifies response',async()=>{
 const decidedAt='2026-11-02T02:00:00.123456+00:00';
 const request={...rows[1],id:'50000000-0000-4000-8000-000000000061',
  decidedAt,canEditDecision:true,otPolicy:'duration-v1',submissionSource:'employee'};
 const calls=[];
 const snap={mode:'ACTIVE',actorId:admin,workspaceId:workspace,
  scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,durationOtContract:'tt-duration-ot-1',
  durationOtApprover:true,durationOtHrApprover:true,rows:[request]};
 const handlers={timetracker_ot_edit_decision:args=>{
  calls.push(args);
  return {id:request.id,workspaceId:workspace,previousStatus:args.p_expected_status,
   status:args.p_decision,decidedBy:admin,otPolicy:'duration-v1',submissionSource:'employee'};
 }};
 const client=setup({role:'HR',snapshot:snap,rpcHandlers:handlers});
 assert.equal((await client.editOvertimeDecision(board,request.id,'Approved',decidedAt,'Rejected')).status,'Rejected');
 assert.deepEqual(calls,[{p_board_id:board,p_request_id:request.id,p_expected_status:'Approved',
  p_expected_decided_at:decidedAt,p_decision:'Rejected'}]);
 await assert.rejects(()=>client.editOvertimeDecision(board,request.id,'Approved','2026-11-02T01:00:00Z','Rejected'),/changed or is outside/);
 const denied=setup({role:'HR',snapshot:{...snap,rows:[{...request,canEditDecision:false}]},rpcHandlers:handlers});
 await assert.rejects(()=>denied.editOvertimeDecision(board,request.id,'Approved',decidedAt,'Rejected'),/changed or is outside/);
 const reverse=setup({role:'HR',snapshot:{...snap,rows:[{...request,status:'Rejected'}]},rpcHandlers:handlers});
 assert.equal((await reverse.editOvertimeDecision(board,request.id,'Rejected',decidedAt,'Approved')).status,'Approved');
 assert.equal(calls.length,2);
});


test('signed OT fixtures on adjacent Philippine weeks select their real date window',()=>{
 const saturday=new Date('2026-11-28T15:59:59Z');
 const sunday=new Date('2026-11-28T16:00:00Z');
 assert.equal(timeTrackerOtWeekOffsetForDate('2026-11-29',saturday),1);
 assert.equal(timeTrackerOtWeekOffsetForDate('2026-11-25',sunday),-1);
 for(const at of [saturday,sunday]){
  for(const day of ['2026-11-24','2026-11-25','2026-11-28','2026-11-29','2026-11-30']){
   const week=timeTrackerOtWeek(timeTrackerOtWeekOffsetForDate(day,at),at);
   assert.ok(week.days.includes(day));
  }
 }
});

test('OT reference has four duration cards and duration-only self-filing layout',()=>{
 const html=renderAll({requests:rows,access:{otContractActive:true,durationOtContractActive:true},modalOpen:true,now});
 assert.equal((html.match(/class="tt-ot-reference-metric /g)||[]).length,4);
 assert.equal((html.match(/<h3>Overtime<\/h3>/g)||[]).length,1);
 assert.match(html,/value="Myself" readonly/);assert.match(html,/<span>Filed by<\/span><span>Approved \/ Rejected by<\/span>/);
 assert.doesNotMatch(html,/tt-ot-start|tt-ot-end|Overtime starts|Overtime ends/);
  assert.match(html,/id="tt-ot-duration-hours"[^>]*type="number"/);
  assert.doesNotMatch(html,/id="tt-ot-duration-hours"[^>]*readonly/);
 assert.doesNotMatch(html,/<summary>View<\/summary>/);
});

test('global search can reveal the exact authorized OT request without restoring View',()=>{
 const first={...rows[0],id:'target',task:'<b>Selected signed reason</b>'};
 const second={...rows[1],id:'other',task:'Unselected signed reason'};
 const html=renderAll({requests:[first,second],expandedRequestIds:['target'],now});
 assert.equal((html.match(/aria-label="Selected overtime request"/g)||[]).length,1);
 assert.match(html,/&lt;b&gt;Selected signed reason&lt;\/b&gt;/);
 assert.doesNotMatch(html,/<b>Selected signed reason<\/b>|<summary>View<\/summary>/);
 assert.match(html,/class="tt-ot-reference-reason"><small>Reason<\/small><span>Unselected signed reason<\/span><\/div>/);
 assert.doesNotMatch(renderAll({requests:[second],expandedRequestIds:['target'],now}),/aria-label="Selected overtime request"/);
});

test('OT filer and latest reviewer are separate signed fields for every visible status',()=>{
 const approved={...rows[0],id:'approved-attribution',status:'Approved',filedByName:'Original Filer',reviewerName:'Approving HR'};
 const rejected={...approved,id:'rejected-attribution',status:'Rejected',reviewerName:'Rejecting Admin'};
 const pending={...approved,id:'pending-attribution',status:'Submitted',reviewerName:'Stale Reviewer'};
 const html=renderAll({requests:[approved,rejected,pending],access:{moduleRole:'Employee'},now});
 assert.match(html,/<span>Filed by<\/span><span>Approved \/ Rejected by<\/span>/);
 assert.equal((html.match(/<span>Original Filer<\/span>/g)||[]).length,3);
 assert.match(html,/<small>Approved by<\/small><span>Approving HR<\/span>/);
 assert.match(html,/<small>Rejected by<\/small><span>Rejecting Admin<\/span>/);
 assert.match(html,/<small>Decision<\/small><span>Awaiting review<\/span>/);
 assert.doesNotMatch(html,/Stale Reviewer/);
 const unknown=renderAll({requests:[{...approved,reviewerName:''}],now});
 assert.match(unknown,/<small>Approved by<\/small><span>Name unavailable<\/span>/);
 const escaped=renderAll({requests:[{...approved,reviewerName:'<script>bad</script>',filedByName:'<b>filer</b>'}],now});
 assert.match(escaped,/&lt;script&gt;bad&lt;\/script&gt;/);
 assert.match(escaped,/&lt;b&gt;filer&lt;\/b&gt;/);
 assert.doesNotMatch(escaped,/<script>/);
});

test('OT table preserves the submitted reason in its own column before Requested and Final OT',()=>{
 const reason='<b>Urgent site inspection</b> & equipment follow-up';
 const html=renderAll({
  requests:[{...rows[0],id:'reason-column',task:reason}],
  access:{otContractActive:true,durationOtContractActive:true},now
 });
 const headerStart=html.indexOf('<div class="tt-ot-reference-row tt-ot-reference-labels">');
 const headerEnd=html.indexOf('</div>',headerStart);
 const header=headerStart>=0&&headerEnd>headerStart?html.slice(headerStart,headerEnd):'';
 const headerTokens=[
  '<span>Employee</span>',
  '<button type="button" data-action="tt-ot-sort" aria-label="Sort by date">Date ',
  '<span>Reason</span>',
  '<span>Requested</span>',
  'Final OT</span>',
  '<span>Filed by</span>',
  '<span>Approved / Rejected by</span>',
  '<span>Status</span>',
  '<span>Actions</span>'
 ];
 let previous=-1;
 for(const token of headerTokens){
  const position=header.indexOf(token);
  assert.ok(position>previous,'Missing or misordered OT column: '+token);
  previous=position;
 }
 assert.ok(html.includes('class="tt-ot-reference-reason"><small>Reason</small><span>&lt;b&gt;Urgent site inspection&lt;/b&gt; &amp; equipment follow-up</span></div>'));
 assert.doesNotMatch(html,/<b>Urgent site inspection/);
 assert.match(html,/class="[^"]*\btt-ot-reference-filer\b[^"]*"/);
 assert.match(html,/class="[^"]*\btt-ot-reference-reviewer\b[^"]*"/);
 const missingReason=renderAll({requests:[{...rows[0],task:''}],now});
 assert.ok(missingReason.includes('class="tt-ot-reference-reason"><small>Reason</small><span>—</span></div>'));
});

test('same-day non-overlapping OT intervals remain separate in totals and the request list',()=>{
 const sameDate=[
  {...rows[0],id:'same-day-interval-one',date:'2026-11-02',status:'Submitted',
   otPolicy:'duration-v1',intervalStartAt:'2026-11-02T02:00:00.000Z',
   intervalEndAt:'2026-11-02T04:00:00.000Z',durationMinutes:120},
  {...rows[0],id:'same-day-interval-two',date:'2026-11-02',status:'Approved',
   otPolicy:'duration-v1',intervalStartAt:'2026-11-02T04:00:00.000Z',
   intervalEndAt:'2026-11-02T06:00:00.000Z',durationMinutes:120}
 ];
 const metrics=timeTrackerOtMetrics(sameDate,{weekOffset:0},now);
 assert.equal(metrics.all.length,2);
 assert.equal(metrics.submitted,1);
 assert.equal(metrics.approved,1);
 assert.equal(metrics.pendingMinutes,120);
 assert.equal(metrics.approvedMinutes,120);
 const html=renderAll({requests:sameDate,
  access:{otContractActive:true,durationOtContractActive:true},now});
 assert.match(html,/data-request-id="same-day-interval-one"/);
 assert.match(html,/data-request-id="same-day-interval-two"/);
});


test('explicit AM/PM placement preserves the existing exact-minute duration contract',()=>{
 const reason='Overnight service maintenance',draft={date:'2026-11-01',durationMinutes:240,placementTime:'10:00 PM',reason};
 assert.deepEqual(timeTrackerOtPlacement('12:00 AM',120),{startTime:'00:00',endTime:'02:00',nextDay:false});
 assert.deepEqual(timeTrackerOtPlacement('12:00 PM',120),{startTime:'12:00',endTime:'14:00',nextDay:false});
 assert.deepEqual(timeTrackerOtPlacement('10:00 PM',240),{startTime:'22:00',endTime:'02:00',nextDay:true});
 for(const placementTime of ['22:00','13:00 PM','7:60 PM','7:30'])
  assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,placementTime},now).valid,false);
 const directory=[{id:worker,status:'active'}];
 for(const durationMinutes of [1,45,360,480]){
  assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,placementTime:'',durationMinutes},now).valid,true);
  assert.equal(validatePlacedManualOvertimeDraft({...draft,employeeId:worker,date:'2026-11-09',placementTime:'',durationMinutes},directory,now).valid,true);
 }
 for(const durationMinutes of [1,45,425,480,720])assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,durationMinutes},now).valid,true);
 // A placed interval must have ended: 20 hours from 10:00 PM ends the next evening.
 assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,durationMinutes:1200},now).valid,false);
 assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,placementTime:'12:00 PM',durationMinutes:1200},now).valid,true);
 for(const durationMinutes of [0,1201])assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,durationMinutes},now).valid,false);
 assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,date:'2026-10-03',placementTime:''},now).valid,true);
 assert.equal(validatePlacedEmployeeOvertimeDraft({...draft,date:'2026-10-03'},now).valid,false);
 const placed=validatePlacedEmployeeOvertimeDraft(draft,now);
 assert.equal(placed.valid,true);assert.equal(placed.endAt-placed.startAt,14400000);
 assert.equal(validatePlacedManualOvertimeDraft({...draft,employeeId:worker},directory,now).valid,true);
 assert.equal(validatePlacedManualOvertimeDraft({...draft,employeeId:worker,date:'2026-11-03'},directory,now).valid,false);
 const markup=renderAll({modalOpen:true,form:draft,now});
 // CP-TT-OT-UI-02: the filing form no longer offers an "Overtime placement" field.
 assert.doesNotMatch(markup,/id="tt-ot-placement"|Overtime placement/);
 assert.match(markup,/max="20"/);
});
test('explicit placement uses existing signed interval RPCs and validates returned instants',async()=>{
 const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const manualDate=new Date(Date.parse(today+'T00:00:00Z')-2*86400000).toISOString().slice(0,10);
 const base={mode:'ACTIVE',actorId:admin,workspaceId:workspace,scope:'OWN_OT_ONLY',bootstrapApprover:false,durationOtContract:'tt-duration-ot-1',rows:[]};
 const reason='Overnight service maintenance',durationMinutes=120,placementTime='10:00 PM';
 const makeReceipt=(d,manual)=>({id:'50000000-0000-4000-8000-000000000051',workspaceId:workspace,ownerId:'cloud:'+(manual?worker:admin),status:'Submitted',otPolicy:manual?'manual-duration-v1':'duration-v1',durationMinutes,intervalStartAt:new Date(d+'T22:00:00+08:00').toISOString(),intervalEndAt:new Date(Date.parse(d+'T22:00:00+08:00')+7200000).toISOString(),...(manual?{submittedBy:admin,submissionSource:'manual_admin'}:{})});
 let args;
 const employeeClient=setup({role:'Employee',snapshot:base,rpcHandlers:{timetracker_ot_submit_interval:p=>(args=p,makeReceipt(today,false))}});
 await employeeClient.submitOvertime(board,{date:today,durationMinutes,placementTime,reason});
 assert.deepEqual(args,{p_board_id:board,p_date:today,p_reason:reason,p_start_time:'22:00',p_end_time:'00:00'});
 const manualClient=setup({role:'System Admin',snapshot:{...base,manualOtManager:true,durationOtApprover:true},rpcHandlers:{timetracker_ot_submit_manual_interval:p=>(args=p,makeReceipt(manualDate,true))}});
 await manualClient.submitManualOvertime(board,{date:manualDate,employeeId:worker,durationMinutes,placementTime,reason});
 assert.deepEqual(args,{p_board_id:board,p_owner_id:worker,p_date:manualDate,p_reason:reason,p_start_time:'22:00',p_end_time:'00:00'});
 const badClient=setup({role:'Employee',snapshot:base,rpcHandlers:{timetracker_ot_submit_interval:()=>({...makeReceipt(today,false),intervalEndAt:'2020-01-01T00:00:00Z'})}});
 await assert.rejects(()=>badClient.submitOvertime(board,{date:today,durationMinutes,placementTime,reason}),/receipt is not verified/);
});

test('existing OT advisory counts only active rows for the selected owner and date',()=>{
 const date='2026-11-02',ownerId='cloud:'+worker;
 const authorized=[
  {id:'a',ownerId,date,status:'Approved',durationMinutes:390},
  {id:'b',ownerId,date,status:'Submitted',durationMinutes:425},
  {id:'c',ownerId,date,status:'Rejected',durationMinutes:120},
  {id:'d',ownerId:'cloud:'+admin,date,status:'Approved',durationMinutes:300},
  {id:'e',ownerId,date:'2026-11-03',status:'Approved',durationMinutes:300}
 ];
 const text=timeTrackerOtExistingSummary(authorized,ownerId,date);
 assert.match(text,/Approved: 1 request\(s\), 6h 30m/);
 assert.match(text,/Pending: 1 request\(s\), 7h 5m/);
 assert.match(text,/do not establish non-overlap or attendance credit/);
 assert.equal(timeTrackerOtExistingSummary(authorized,ownerId,'2026-11-04'),'');
 assert.equal(timeTrackerOtExistingSummary(authorized,'',date),'');
 assert.equal(timeTrackerOtExistingSummary(undefined,ownerId,date),'');
 assert.match(timeTrackerOtExistingSummary([...authorized,{id:'f',ownerId,date,status:'Approved',durationMinutes:null}],ownerId,date),/unavailable durations/);
 const html=renderAll({requests:authorized,access:{
  userId:worker,manualOtManager:true,otContractActive:true,durationOtContractActive:true,
  overviewDirectory:[{id:worker,status:'active',display_name:'Worker One'}]
 },modalOpen:'manual',form:{employeeId:worker,date,durationMinutes:425},now});
 assert.match(html,/data-tt-ot-existing-summary role="status">Existing overtime in loaded records/);
 assert.match(html,/Pending: 1 request\(s\), 7h 5m/);
});
test('manual overtime advisory refreshes when employee or date changes',()=>{
 const control=value=>({value,textContent:'',hidden:false,setCustomValidity(){},setAttribute(){},removeAttribute(){}});
 const nodes={
  '#tt-ot-manual-employee':control(worker),'#tt-ot-manual-date':control('2026-11-02'),
  '#tt-ot-manual-duration-hours':control('7'),'#tt-ot-manual-duration-minutes':control('5'),
  '[data-tt-ot-existing-summary]':control('')
 };
 const form={id:'tt-ot-manual-form',querySelector:selector=>nodes[selector]||null};
 const authorized=[{ownerId:'cloud:'+worker,date:'2026-11-02',status:'Approved',durationMinutes:390}];
 updateTimeTrackerManualOtPreview(form,authorized);
 assert.match(nodes['[data-tt-ot-existing-summary]'].textContent,/6h 30m/);
 assert.equal(nodes['[data-tt-ot-existing-summary]'].hidden,false);
 nodes['#tt-ot-manual-date'].value='2026-11-03';
 updateTimeTrackerManualOtPreview(form,authorized);
 assert.equal(nodes['[data-tt-ot-existing-summary]'].textContent,'');
 assert.equal(nodes['[data-tt-ot-existing-summary]'].hidden,true);
});

test('OJT manual filing retains its signed duration-only path and roster',()=>{
 const internId='ojt:00000000-0000-4000-8000-000000000009';
 const html=renderAll({access:{
  manualOtManager:true,otContractActive:true,durationOtContractActive:true,
  overviewDirectory:[{id:worker,status:'active',display_name:'Worker One'}],
  ojtInterns:[{id:internId.slice(4),name:'Intern One'}]
 },modalOpen:'manual',form:{employeeId:internId,date:'2026-11-09',durationMinutes:425,placementTime:'10:00 PM'},now});
 assert.match(html,/Intern One \(OJT\)/);
 assert.match(html,/id="tt-ot-manual-date" type="date" required max="2026-11-09"/);
 assert.doesNotMatch(html,/tt-ot-manual-placement|Overtime placement/);
});

test('historical exact placement exposes only the signed existing edit capability',()=>{
 const request={id:'50000000-0000-4000-8000-000000000051',ownerId:'cloud:'+worker,name:'Worker One',date:'2026-11-01',status:'Approved',otPolicy:'manual-duration-v1',durationMinutes:425,canEditRequest:true};
 const access={otContractActive:true,durationOtContractActive:true,exactPlacementOtContractActive:true};
 assert.equal(canPlaceHistoricalOvertime(request,access,now),true);
 assert.equal(canPlaceHistoricalOvertime(request,{},now),false);
 assert.equal(canPlaceHistoricalOvertime({...request,canEditRequest:false},access,now),false);
 assert.equal(canPlaceHistoricalOvertime({...request,intervalStartAt:'2026-11-01T14:00:00Z'},access,now),false);
 const form=validateHistoricalOvertimePlacement(request,'10:00 PM',now);
 assert.equal(form.valid,true);assert.equal(form.endTime,'05:05');assert.equal(form.endAt-form.startAt,425*60000);
 assert.equal(validateHistoricalOvertimePlacement({...request,date:'2026-11-03'},'10:00 PM',now).valid,false);
 // CP-TT-OT-UI-02: placement is no longer offered from the request list.
 assert.doesNotMatch(renderAll({requests:[request],access,now}),/data-action="tt-ot-place-request"/);
 assert.match(renderAll({requests:[request],access,now,modalOpen:'place',form:{requestId:request.id,placementTime:'10:00 PM'}}),/id="tt-ot-place-form"/);
});
test('signed historical placement checks exact RPC and receipt',async()=>{
 const id='50000000-0000-4000-8000-000000000051',date='2026-11-01';
 const request={id,ownerId:'cloud:'+admin,name:'Employee',date,status:'Submitted',otPolicy:'duration-v1',durationMinutes:425,canEditRequest:true};
 const snapshot={mode:'ACTIVE',actorId:admin,workspaceId:workspace,scope:'OWN_OT_ONLY',bootstrapApprover:false,durationOtContract:'tt-duration-ot-1',exactPlacementOtContract:'tt-ot-exact-placement-1',rows:[request]};
 const receipt={id,workspaceId:workspace,status:'Submitted',durationMinutes:425,otPolicy:'duration-v1',placedBy:admin,intervalStartAt:'2026-11-01T14:00:00Z',intervalEndAt:'2026-11-01T21:05:00Z'};
 let args;
 const client=setup({role:'Employee',snapshot,rpcHandlers:{timetracker_ot_place_request:p=>(args=p,receipt)}});
 await client.placeOvertimeRequest(board,id,'10:00 PM');
 assert.deepEqual(args,{p_board_id:board,p_request_id:id,p_expected_status:'Submitted',p_expected_duration_minutes:425,p_start_time:'22:00'});
 const bad=setup({role:'Employee',snapshot,rpcHandlers:{timetracker_ot_place_request:()=>({...receipt,intervalEndAt:'2026-11-01T21:00:00Z'})}});
 await assert.rejects(()=>bad.placeOvertimeRequest(board,id,'10:00 PM'),/receipt is not verified/);
});

test('OT maximum request is 20 hours (1200 minutes)',()=>{
 assert.equal(TT_OT_MAX_REQUEST_MINUTES,1200);
 const sql20=readFileSync(new URL('../../supabase/migrations/20261208040000_cp_tt_ot_max_20_hours.sql',import.meta.url),'utf8');
 assert.match(sql20,/'BETWEEN 1 AND 1200'/);
 assert.match(sql20,/'<= 1200\)'/);
 // The 20-hour migration supersedes the unapplied 12-hour candidate.
 // It accepts either legacy 8-hour or 12-hour constraints and widens them directly to 20 hours.
 assert.ok(sql20.includes("<= (480|720)\\)"));
 assert.ok(sql20.includes("BETWEEN 1 AND (480|720)\\M"));
});

test('OT date range: validation, single day, ordering and period selection',()=>{
 assert.deepEqual(validateTimeTrackerOtRange({}),{valid:true,from:'',to:''});
 assert.deepEqual(validateTimeTrackerOtRange({from:'2026-11-01',to:'2026-11-30'}),{valid:true,from:'2026-11-01',to:'2026-11-30'});
 assert.deepEqual(validateTimeTrackerOtRange({from:'2026-11-05'}),{valid:true,from:'2026-11-05',to:'2026-11-05'});
 assert.deepEqual(validateTimeTrackerOtRange({to:'2026-11-05'}),{valid:true,from:'2026-11-05',to:'2026-11-05'});
 assert.equal(validateTimeTrackerOtRange({from:'2026-11-30',to:'2026-11-01'}).valid,false);
 assert.equal(validateTimeTrackerOtRange({from:'2026-02-30',to:'2026-03-01'}).valid,false);
 assert.equal(validateTimeTrackerOtRange({from:'2000-01-01',to:'2026-01-01'}).valid,false);
 const week=timeTrackerOtPeriod({},now);
 assert.equal(week.custom,false);assert.equal(week.start,'2026-11-01');assert.equal(week.end,'2026-11-07');
 const range=timeTrackerOtPeriod({from:'2026-10-15',to:'2026-11-02'},now);
 assert.deepEqual([range.custom,range.start,range.end,range.label],[true,'2026-10-15','2026-11-02','Oct 15, 2026 – Nov 2, 2026']);
});

test('OT date range filters rows across weeks and renders From/To with search on the left',()=>{
 const base={ownerId:'cloud:'+worker,name:'Worker One',status:'Approved',otPolicy:'duration-v1',durationMinutes:60,task:'Range filter check'};
 const rangeRows=[{...base,id:'oct',date:'2026-10-20'},{...base,id:'nov',date:'2026-11-03'},{...base,id:'dec',date:'2026-12-10'}];
 assert.deepEqual(timeTrackerOtMetrics(rangeRows,{},now).all.map(r=>r.id),['nov']);
 const ranged=timeTrackerOtMetrics(rangeRows,{from:'2026-10-01',to:'2026-11-30'},now);
 assert.deepEqual(ranged.all.map(r=>r.id).sort(),['nov','oct']);
 assert.equal(ranged.approvedMinutes,120);
 const html=renderAll({requests:rangeRows,filters:{from:'2026-10-01',to:'2026-11-30'},now});
 assert.match(html,/id="tt-ot-range-form"/);
 assert.match(html,/id="tt-ot-range-from" name="from" type="date" value="2026-10-01"/);
 assert.match(html,/id="tt-ot-range-to" name="to" type="date" value="2026-11-30"/);
 assert.match(html,/data-action="tt-ot-range-clear"/);
 assert.match(html,/Oct 1, 2026 – Nov 30, 2026/);
 const filters=html.slice(html.indexOf('tt-ot-reference-filters'));
 assert.ok(filters.indexOf('id="tt-ot-search"')<filters.indexOf('class="tt-ot-tabs"'),'search comes before the status tabs');
 const plain=renderAll({requests:rangeRows,now});
 assert.doesNotMatch(plain,/tt-ot-range-clear/);
 assert.match(plain,/id="tt-ot-range-from" name="from" type="date" value=""/);
 assert.match(renderAll({requests:[],filters:{from:'2026-10-01',to:'2026-10-02'},now}),/No overtime in this date range/);
});
