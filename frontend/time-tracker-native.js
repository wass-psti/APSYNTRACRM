import {isTimeTrackerHomeNoteRequired,timeTrackerWorkNoteRule} from './time-tracker-offsite-note.js';
import {TT_LOCATIONS,creditedAttendanceMs,creditedAttendanceRecordMs,completedLogWorkDurationMs,manilaClockMinutes,TT_PHT_OFFSET_MS} from './time-tracker-policy.js';
export {TT_LOCATIONS,creditedAttendanceMs} from './time-tracker-policy.js';
import {projectTimeTrackerOverview,mergeTimeTrackerOjtOverview,TT_TEAM_OVERVIEW_ROLES} from './time-tracker-overview.js';
import {projectTimeTrackerLog} from './time-tracker-history.js';
import {projectTimeTrackerOtRows,legacyPlacedOtMinutes,canPlaceHistoricalOvertime,validateHistoricalOvertimePlacement,validatePlacedEmployeeOvertimeDraft,validatePlacedManualOvertimeDraft,validateManualDurationOvertimeDraft,validateOvertimeRequestEdit,timeTrackerOtManualRoster,TT_OT_WRITES_ACCEPTED} from './time-tracker-overtime.js?v=cp-tt-ot-row-menu-01-20261229';
import {projectTimeTrackerTeamDirectory,projectTimeTrackerTeamDepartments,TT_TEAM_DEPARTMENTS,validTimeTrackerDepartmentName} from './time-tracker-team.js';
import {projectTimeTrackerEmployees,projectTimeTrackerEmployeeDepartments,projectTimeTrackerDepartmentCatalog,canViewTimeTrackerEmployees} from './time-tracker-application.js';
import {validateTimeTrackerGps} from './time-tracker-gps.js';
import {beginTimeTrackerGpsCapture,observeTimeTrackerGpsPermission,
 observeTimeTrackerGpsLifecycle,gpsPositionFailureReason,recordTimeTrackerGpsDiagnostic}
 from './time-tracker-gps-diagnostics.js';
import {projectOjtRoster,projectOjtAdmin,projectOjtAdminAttendance,projectOjtShiftPolicy,projectOjtAttendanceMetadata,TIMETRACKER_SHARED_OJT_USER_ID} from './apps/TimeTracker/time-tracker-ojt.js';
import {expectedShift,projectShiftChanges,projectTimeTrackerLatePolicy,setTimeTrackerLatePolicy,timeTrackerArrival} from './apps/TimeTracker/time-tracker-late-policy.js';
import {builtinTimeTrackerHolidays,projectTimeTrackerHolidays} from './apps/TimeTracker/time-tracker-holidays.js';
import {projectClockOutConfirmSnapshot,projectOwnClockOutConfirm,withClockOutConfirm} from './apps/TimeTracker/time-tracker-clockout-confirm.js';
/** CP-TT-OT-SNAPSHOT-PERF-01: a database statement timeout or gateway timeout. */
export function timeTrackerReadTimedOut(error){
 const code=String(error?.code??'');
 const msg=String(error?.message??error??'');
 return code==='57014'||[408,504,544].includes(Number(error?.status))||
  /statement timeout|canceling statement|timed? ?out/i.test(msg);
}
/**
 * TimeTracker native APSYNTRA adapter. Source reference: TimeTracker v2.0.14.
 * No standalone app, storage shim, local JWT, synthetic rows, or privileged key.
 * All attendance mutations use the existing atomic signed PostgreSQL RPC.
 */
const moduleId='time-tracker';
// The client supports the signed v2 protocol, but the server capability must also pass.
// A missing, expired, revoked or mismatched capability keeps all writes disabled.
export const TT_LIVE_ATTENDANCE_WRITES_ACCEPTED=true;
const stateKey='timetracker.attendance.v1';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const TT_DEPARTMENTS=TT_TEAM_DEPARTMENTS;
export const TT_ROLES=Object.freeze([
 'System Admin','IT Administrator','HR','Supervisor','Finance','OJT','Employee'
]);
// These roles can read the existing signed, recorded GPS evidence snapshot.
export const TT_GPS_EVIDENCE_ROLES=Object.freeze(['Supervisor','HR','System Admin']);
/** CP-TT-VISIBILITY-01: every TimeTracker role may read recorded attendance GPS
 * (Log details, own and co-workers'). The workspace GPS page keeps TT_GPS_EVIDENCE_ROLES. */
export const TT_LOG_GPS_ROLES=Object.freeze(['System Admin','IT Administrator','HR','Supervisor','Finance','Employee','OJT']);
/** Roles whose own list_module_state projection is not workspace-wide; they use the signed shared read. */
export const TT_SHARED_READ_ROLES=Object.freeze(TT_ROLES.filter(role=>!TT_TEAM_OVERVIEW_ROLES.includes(role)));
export const TT_POLICY=Object.freeze({
 version:'1.0',standardClockInMinutes:480,unpaidBreakStartMinutes:720,
 unpaidBreakEndMinutes:780,requiredWorkMs:9*60*60*1000
});
const deny=(message)=>{throw new Error(message);};
const attendanceRevisionConflictError=(message='Attendance records changed. Refresh the Log before retrying.')=>{
 const error=new Error(message);
 error.name='ApiError';
 error.status=409;
 error.code='TT_ATTENDANCE_REVISION_CONFLICT';
 return error;
};
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const safeTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
/** Stable visible-data fingerprint without serializing duplicated attendance projections. */
export function timeTrackerBackgroundSnapshotSignature(snapshot){
 if(snapshot?.status!=='VERIFIED_READ')return '';
 const access=snapshot.access||{},policy=access.latePolicy||{};
 const rowFields=['id','ownerId','internId','name','status','clockIn','clockOut','date','start','end',
  'durationMinutes','decidedAt','task','location','department','workNote','shiftPolicy',
  'attendanceMetadata','classification','creditedMs','workDurationMs','automatic','adminRecorded',
  'closureMethod','scheduledCutoff','canWithdraw','canReviewOt','canReviewDuration',
  'canEditDecision','isManual','submittedBy','decisionNote','lateMinutes','isOjt',
  'clockOutMethod','clockOutBasis','manualEntry','overtimeMinutes'];
 const rows=values=>Array.isArray(values)?values.map(row=>rowFields.map(field=>row?.[field]??null)):null;
 const attendanceRows=values=>Array.isArray(values)?values.map(row=>[
  row?.id??null,row?.ownerId??null,row?.clockIn??null,row?.clockOut??null,
  row?.location??null,row?.department??null,row?.workNote??null,row?.status??null,
  row?.classification??null,row?.creditedMs??null,row?.workDurationMs??null,
  row?.automatic??null,row?.adminRecorded??null
 ]):null;
 // Keep the 25k-row Log fingerprint bounded: histories are append-only and capped
 // at 20 entries, so count plus the newest visible entry detects new activity.
 const historySummary=values=>{
  if(!Array.isArray(values))return null;
  const latest=values[values.length-1];
  return [values.length,latest?[
   latest.field??null,latest.previous??null,latest.next??null,latest.note??null,
   latest.reason??null,latest.changedAt??null,latest.changedByName??null,
   latest.changedByRole??null
  ]:null];
 };
 const logRows=values=>Array.isArray(values)?values.map(row=>[
  row?.id??null,row?.ownerId??null,row?.name??null,row?.status??null,
  row?.clockIn??null,row?.clockOut??null,row?.department??null,row?.location??null,
  row?.classification??null,row?.clockOutMethod??null,row?.clockOutBasis??null,
  row?.workNote??null,row?.creditedMs??null,row?.workDurationMs??null,
  row?.automatic??null,row?.adminRecorded??null,row?.lateMinutes??null,
  row?.manualEntry??null,row?.overtimeMinutes??null,
  row?.clockOutConfirm??null,
  historySummary(row?.noteHistory),historySummary(row?.timeHistory)
 ]):null;
 const people=values=>Array.isArray(values)?values.map(row=>[
  row?.id??null,row?.display_name??null,row?.name??null,row?.status??null,
  row?.role??null,row?.module_role??null,row?.department??null
 ]):null;
 const autoClockout=snapshot.autoClockout?{...snapshot.autoClockout}:null;
 if(autoClockout)delete autoClockout.lastEvaluatedAt;
 const shared=snapshot.sharedRead;
 const presentation={
  status:snapshot.status,clockOnly:snapshot.clockOnly,revision:snapshot.revision,
  active:rows(snapshot.active?[snapshot.active]:[]),
  records:attendanceRows(snapshot.records),
  log:snapshot.log?{scope:snapshot.log.scope,rows:logRows(snapshot.log.rows)}:null,
  overview:snapshot.overview?{
   scope:snapshot.overview.scope,day:snapshot.overview.day,
   peopleCount:snapshot.overview.peopleCount,activeCount:snapshot.overview.activeCount,
   completedCount:snapshot.overview.completedCount,lateCount:snapshot.overview.lateCount,
   onsiteCount:snapshot.overview.onsiteCount,onTimeRate:snapshot.overview.onTimeRate,
   averageCreditedMs:snapshot.overview.averageCreditedMs,
   arrivalBeforeEight:snapshot.overview.arrivalBeforeEight,
   stagnantCount:snapshot.overview.stagnantCount,
   locations:snapshot.overview.locations,departmentCounts:snapshot.overview.departmentCounts,
   hourly:snapshot.overview.hourly,
   lateRows:Array.isArray(snapshot.overview.rows)?snapshot.overview.rows.map(row=>[row?.id??null,row?.lateMinutes??null]):null
  }:null,
  access:{
   userId:access.userId,workspaceId:access.workspaceId,boardId:access.boardId,
   platformRole:access.platformRole,moduleRole:access.moduleRole,
   attendanceWritesAccepted:access.attendanceWritesAccepted,
   employeeDepartment:access.employeeDepartment,
   employees:people(access.employees),
   overviewDirectory:people(access.overviewDirectory),
   otDirectory:people(access.otDirectory),
   departmentCatalog:access.departmentCatalog,
   shiftChanges:[...(access.shiftChanges||[])],
   latePolicy:{revision:policy.revision,byUser:policy.byUser},
   otScope:access.scope,bootstrapApprover:access.bootstrapApprover,
   manualOtManager:access.manualOtManager,otContractActive:access.otContractActive,
   durationOtContractActive:access.durationOtContractActive,
   exactPlacementOtContractActive:access.exactPlacementOtContractActive,
   durationOtApprover:access.durationOtApprover,durationOtHrApprover:access.durationOtHrApprover,
   departmentOtApprover:access.departmentOtApprover,otSelfApprover:access.otSelfApprover,
   otApprovalDepartments:access.otApprovalDepartments,ojtInterns:access.ojtInterns
  },
  otRequests:rows(snapshot.otRequests),otUnavailable:snapshot.otUnavailable===true,autoClockout,clockOutConfirm:snapshot.clockOutConfirm??null,autoClockoutUnavailable:snapshot.autoClockoutUnavailable,
  sharedRead:shared?{
   internId:shared.internId,ojtParity:shared.ojtParity,directory:people(shared.directory),
   internAttendance:rows(shared.internAttendance),overtime:rows(shared.overtime)
  }:null,
  ojtSharedAttendance:rows(snapshot.ojtSharedAttendance),
  ojtPeerReadUnavailable:snapshot.ojtPeerReadUnavailable,
  ojtRoster:snapshot.ojtRoster,ojtAdmin:snapshot.ojtAdmin,
  ojtAdminAttendance:snapshot.ojtAdminAttendance
 };
 return JSON.stringify(presentation,(_key,value)=>
  value instanceof Map?[...value.entries()]:
  value instanceof Set?[...value]:value);
}
/** Background reads cannot replace newer, differently scoped or more complete snapshots. */
export function canApplyTimeTrackerBackgroundSnapshot({
 snapshotAtRead,currentSnapshot,viewAtRead,currentView,runAtRead,currentRun,fresh
}){
 if(snapshotAtRead!==currentSnapshot||viewAtRead!==currentView||runAtRead!==currentRun||
    fresh?.status!=='VERIFIED_READ'||(fresh.clockOnly===true&&currentView!=='clock'))return false;
 const next=fresh.access,previous=currentSnapshot?.access;
 if(!next?.userId||!next?.workspaceId||!next?.boardId)return false;
 if(previous&&(next.userId!==previous.userId||next.workspaceId!==previous.workspaceId||
    next.boardId!==previous.boardId))return false;
 const nextRevision=Number(fresh.revision),previousRevision=Number(currentSnapshot?.revision||0);
 if(!Number.isSafeInteger(nextRevision)||!Number.isSafeInteger(previousRevision)||
    nextRevision<previousRevision)return false;
 return true;
}
export function attendanceClassification(record,shiftChanges){
 if(record?.clockOut?.status==='administratively_closed'||record?.reconciliation?.type==='legacy_duplicate_session')
  return 'Administrative closure';
 if(!safeTime(record?.clockIn?.timestamp))return 'Unknown';
 // Per-employee late rule (CP-TT-LATE-POLICY-01); standard 8:00 AM without a signed policy.
 const planned=expectedShift(record.ownerId,record.clockIn.timestamp,{shiftChanges});
 if(planned)return manilaClockMinutes(record.clockIn.timestamp)>manilaClockMinutes(planned)?'Late':'On time';
 return timeTrackerArrival(record.ownerId,record.clockIn.timestamp);
}
export function projectOwnAttendance(value,userId,shiftChanges){
 if(!uuid.test(userId||''))deny('A verified user is required');
 let state;
 try{state=typeof value==='string'?JSON.parse(value):value;}
 catch{deny('Attendance state is malformed');}
 if(!isRecord(state)||state.version!==1||!Array.isArray(state.records))
  deny('Attendance state contract invalid');
 if(state.records.length>25000)deny('Attendance state exceeds permitted read budget');
 const actor='cloud:'+userId;
 const rows=state.records.filter(x=>isRecord(x)&&x.ownerId===actor&&
   typeof x.id==='string'&&x.id.length<=150&&isRecord(x.clockIn)&&safeTime(x.clockIn.timestamp))
 .map(x=>{
  const out=isRecord(x.clockOut)&&safeTime(x.clockOut.timestamp)?x.clockOut:null;
  const label=x.clockOut&&!out?'Unknown':out?'Completed':'Active';
  return Object.freeze({
   id:x.id,ownerId:x.ownerId,clockIn:x.clockIn.timestamp,clockOut:out?.timestamp||null,
   location:String(x.clockIn.location||'—').slice(0,100),
   department:String(x.clockIn.department||'—').slice(0,100),
   workNote:typeof x.clockIn.workNote==='string'?x.clockIn.workNote.slice(0,500):'',
   status:label,classification:attendanceClassification(x,shiftChanges),
   creditedMs:out?creditedAttendanceRecordMs(x,x.clockIn.timestamp,out.timestamp):null,
   workDurationMs:out?completedLogWorkDurationMs(x.clockIn.timestamp,out.timestamp,x.creditedMsOverride):null,
   automatic:out?.automatic===true,
   // Logged on the employee's behalf by HR or a System Admin.
   adminRecorded:x.clockIn.geo?.source==='admin-manual-clockin'
  });
 });
 rows.sort((a,b)=>Date.parse(b.clockIn)-Date.parse(a.clockIn));
 if(rows.filter(x=>x.status==='Active').length>1)
  deny('Conflicting active attendance records require reconciliation');
 return rows;
}
export function projectOwnOvertime(value,userId){
 if(!uuid.test(userId||''))deny('A verified user is required');
 let state;
 try{state=typeof value==='string'?JSON.parse(value):value;}
 catch{deny('Overtime state is malformed');}
 if(!isRecord(state)||state.version!==1||!Array.isArray(state.requests))
  deny('Overtime state contract invalid');
 if(state.requests.length>25000)deny('Overtime state exceeds permitted read budget');
 return state.requests.filter(x=>isRecord(x)&&x.ownerId==='cloud:'+userId&&
  typeof x.id==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')&&
  ['Draft','Submitted','Approved','Rejected'].includes(x.status))
 .map(x=>Object.freeze({
   id:x.id.slice(0,140),ownerId:x.ownerId,date:x.date,status:x.status,
   decidedAt:safeTime(x.decidedAt)?x.decidedAt:null,
   start:typeof x.start==='string'?x.start.slice(0,5):'—',
   end:typeof x.end==='string'?x.end.slice(0,5):'—',
   durationMinutes:Number.isInteger(x.durationMinutes)&&x.durationMinutes>=0&&
    x.durationMinutes<=1200?x.durationMinutes:null,
   task:String(x.task||'').slice(0,160)
 }))
 .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,200);
}
/** Attendance roles that may add a log on an employee's behalf and correct
 * its location, time-in and time-out. The signed RPCs enforce the same rule. */
export const TT_ATTENDANCE_MANAGER_ROLES=Object.freeze(['System Admin','HR']);
/** A log recorded today by HR/System Admin replaces the employee's own clock-in. */
export function timeTrackerAdminRecordedToday(records=[],at=new Date()){
 const day=new Date(new Date(at).getTime()+TT_PHT_OFFSET_MS).toISOString().slice(0,10);
 return (Array.isArray(records)?records:[]).find(r=>r?.adminRecorded===true&&safeTime(r.clockIn)&&
  new Date(Date.parse(r.clockIn)+TT_PHT_OFFSET_MS).toISOString().slice(0,10)===day)||null;
}
export function filterMyAttendancePeriod(records,period='all',at=new Date()){
 if(!['all','today','week','month'].includes(period))deny('Unsupported report period');
 const now=new Date(at);
 if(!Number.isFinite(now.getTime()))deny('Invalid report date');
 let startMs=null;
 if(period!=='all'){
  const local=new Date(now.getTime()+TT_PHT_OFFSET_MS);
  const dayMs=24*60*60*1000;
  startMs=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate())-TT_PHT_OFFSET_MS;
  if(period==='week')startMs-=((local.getUTCDay()+6)%7)*dayMs;
  if(period==='month')startMs=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),1)-TT_PHT_OFFSET_MS;
 }
 return (records||[]).filter(x=>safeTime(x.clockIn)&&
  (startMs===null||(Date.parse(x.clockIn)>=startMs&&
   Date.parse(x.clockIn)<=now.getTime())));
}
function verifiedContext(auth,context,boardId){
 if(!auth||!uuid.test(auth.userId||'')||!isRecord(context)||
  context.user_id!==auth.userId||!uuid.test(context.workspace_id||'')||
  context.profile?.status!=='active'||!uuid.test(boardId||''))
  deny('Active signed APSYNTRA session and dedicated board required');
}
async function checkIdentity(auth,api,expected,boardId){
 const u=await auth.getVerifiedUser();
 const context=await api.context();
 verifiedContext(auth,context,boardId);
 if(u?.id!==expected.userId||context.user_id!==expected.userId||
    context.workspace_id!==expected.workspaceId)
  deny('Signed identity or workspace changed; operation rejected');
 return context;
}
function isMissingClockSnapshot(error){
 return /PGRST202|Could not find the function|Unexpected RPC timetracker_clock_snapshot|function public\.timetracker_clock_snapshot.*does not exist/i
  .test(String(error?.message||error));
}
const nativeStatePairRpc='timetracker_native_state_pair_v1';
function isMissingNativeStatePair(error){
 const code=String(error?.code||'');
 const status=Number(error?.status);
 // An access or session failure must never try a second state endpoint.
 if(status===401||status===403||code==='42501')return false;
 return code==='PGRST202'||(code==='42883'&&
  /function (?:public\.)?timetracker_native_state_pair_v1\b.*does not exist/i.test(String(error?.message||'')));
}
/** One signed bounded read for the two keys consumed by native non-Clock views.
 * The existing full-state endpoint stays available only before deployment. */
export async function readTimeTrackerNativeStatePair(api,boardId){
 let raw;
 try{
  raw=await api.rpc(nativeStatePairRpc,{p_board_id:boardId});
 }catch(error){
  if(!isMissingNativeStatePair(error))throw error;
  return api.rpc('list_module_state',{p_module_id:moduleId});
 }
 if(!Array.isArray(raw)||raw.some(row=>!row||row.scope!=='shared'||
  ![stateKey,'timetracker.ot.v1'].includes(row.state_key)))
  deny('TimeTracker native state pair API contract invalid');
 return raw;
}
function normalizeClockSnapshot(response,access,boardId){
 if(!isRecord(response)||response.contract!=='tt-clock-snapshot-1'||
    response.actorId!==access.userId||response.workspaceId!==access.workspaceId||
    response.boardId!==boardId||response.stateKey!==stateKey||
    response.scope!=='shared'||typeof response.rowFound!=='boolean'||
    !Number.isSafeInteger(Number(response.revision))||Number(response.revision)<0||
    typeof response.value!=='string')
  deny('Signed TimeTracker Clock snapshot identity or schema mismatch');
 const revision=Number(response.revision);
 if(response.rowFound){
  if(revision<1||!safeTime(response.updatedAt))
   deny('Invalid authoritative Clock attendance revision');
  return {state_key:stateKey,scope:'shared',revision,value:response.value};
 }
 if(revision!==0||response.updatedAt!==null)
  deny('Empty TimeTracker Clock snapshot has an invalid revision');
 let empty;
 try{empty=JSON.parse(response.value);}
 catch{deny('TimeTracker Clock snapshot value is malformed');}
 if(empty?.version!==1||!Array.isArray(empty.records)||empty.records.length!==0)
  deny('Empty TimeTracker Clock snapshot contract invalid');
 return null;
}
/** A separate signed, read-only contract; never used for Clock or mutation authority. */
export function projectTimeTrackerSharedRead(response,access,internId=null,latePolicy=undefined){
 if(!isRecord(response)||response.contract!=='tt-shared-read-1'||
    response.actorId!==access.userId||response.workspaceId!==access.workspaceId||
    response.boardId!==access.boardId||response.internId!==internId||
    !Array.isArray(response.directory)||!Array.isArray(response.internAttendance)||
    response.internAttendance.length>25000||!Array.isArray(response.overtime))
  deny('Signed shared TimeTracker read identity or schema mismatch');
 const seenInternRecords=new Set();
 const internAttendance=response.internAttendance.map(row=>{
  if(!isRecord(row)||!uuid.test(row.id||'')||!uuid.test(row.internId||'')||
     seenInternRecords.has(row.id)||typeof row.name!=='string'||
     row.name.trim().length<2||row.name.trim().length>100||!safeTime(row.clockIn)||
     (row.clockOut!==null&&!safeTime(row.clockOut))||
     (row.clockOut!==null&&Date.parse(row.clockOut)<Date.parse(row.clockIn))||
     typeof row.location!=='string'||row.location.length>100||
     (row.workNote!==undefined&&row.workNote!==null&&typeof row.workNote!=='string')||
     (typeof row.workNote==='string'&&row.workNote.length>500))
   deny('Signed shared OJT attendance schema mismatch');
  seenInternRecords.add(row.id);
  return Object.freeze({id:row.id,internId:row.internId,name:row.name.trim(),
   clockIn:row.clockIn,clockOut:row.clockOut,location:row.location,
   closureMethod:row.closureMethod,scheduledCutoff:row.scheduledCutoff,
   ...(row.shiftPolicy!=null?{shiftPolicy:projectOjtShiftPolicy(row.shiftPolicy)}:{}),
   ...projectOjtAttendanceMetadata(row.attendanceMetadata),
   workNote:typeof row.workNote==='string'?row.workNote:''});
 });
 const log=projectTimeTrackerLog({value:response.attendance,directory:response.directory,
  userId:access.userId,moduleRole:access.moduleRole,sharedRead:true,latePolicy});
 const overtime=projectTimeTrackerOtRows(response.overtime.map(r=>({
  ...r,canReviewOt:false,canReviewDuration:false,canEditDecision:false,
  canWithdraw:response.ojtParity===true&&internId!==null&&r.ownerId==='ojt:'+internId&&r.submittedBy===access.userId&&r.status==='Submitted'
 })));
 // Public, read-only Overview of every employee's attendance today (no write capability).
 const overview=internId===null?projectTimeTrackerOverview({value:response.attendance,directory:response.directory,
  userId:access.userId,moduleRole:access.moduleRole,sharedRead:true,latePolicy}):null;
 const directory=Object.freeze(response.directory.filter(u=>isRecord(u)&&uuid.test(u.id||'')&&u.status==='active')
  .map(u=>Object.freeze({id:u.id,display_name:String(u.display_name||'Workforce member').slice(0,100),status:'active'})));
 return Object.freeze({internId,log,overview,directory,ojtParity:response.ojtParity===true,internAttendance:Object.freeze(internAttendance),overtime});
}

export class TimeTrackerNativeClient{
 constructor({auth,api}){this.auth=auth;this.api=api;this.attendanceRevisionFloor=new Map();}
 async access(boardId,{nativeContext=null,includeDirectory=true}={}){
  const {auth,api}=this;
  // The canonical native resolver already verifies active workspace membership,
  // TimeTracker module access, the module role and the exact canonical board.
  // Reuse its route result when available instead of repeating those signed reads.
  const [who,native]=await Promise.all([
   auth.getVerifiedUser(),
   nativeContext?Promise.resolve(nativeContext):api.nativeApplicationBoardContext(moduleId)
  ]);
  if(native?.userId!==who?.id||!uuid.test(who?.id||'')||
     !uuid.test(native?.workspaceId||'')||native?.board?.id!==boardId||
     (native.board?.workspace_id&&native.board.workspace_id!==native.workspaceId)||
     native.board?.name!=='TimeTracker Attendance')
   deny('TimeTracker native application identity or workspace mismatch');
  let users=null,self=null;
  if(includeDirectory){
   users=await api.rpc('list_module_directory',{p_module_id:moduleId});
   if(!Array.isArray(users))deny('TimeTracker central directory unavailable');
   self=users.find(x=>x?.id===who.id&&x.status==='active');
   if(!self||!TT_ROLES.includes(self.module_role))
    deny('Central TimeTracker role assignment unavailable');
  }
  // The canonical native context already contains the signed module role.
  // Clock does not need the employee directory to establish that role.
  const moduleRole=includeDirectory?self.module_role:native.role;
  if(!TT_ROLES.includes(moduleRole))
   deny('Central TimeTracker role assignment unavailable');
  const ctx=await checkIdentity(auth,api,{
   userId:who.id,workspaceId:native.workspaceId
  },boardId);
  // The signed directory may include peers for roster-authorized OT reviewers
  // whose attendance view still has Employee scope. Keep the two projections separate.
  const otDirectory=includeDirectory?users.filter(u=>u&&u.status==='active'&&
    uuid.test(u.id||'')).map(u=>Object.freeze({id:u.id,status:'active',
      display_name:String(u.display_name||'Workforce member').slice(0,100)})):[];
  const overviewDirectory=otDirectory.filter(u=>u.id===who.id||TT_TEAM_OVERVIEW_ROLES.includes(moduleRole));
  // The employee directory is loaded only for views that render it or use it
  // for team/overview projections. Clock needs only the signed module role.
  let employees=null;
  if(includeDirectory&&canViewTimeTrackerEmployees({moduleRole}))try{
   employees=projectTimeTrackerEmployees(users,{
    userId:who.id,workspaceId:ctx.workspace_id,boardId,validRoles:TT_ROLES
   });
  }catch{/* Fail closed for the optional read-only Employees view. */}
  return Object.freeze({userId:who.id,workspaceId:ctx.workspace_id,boardId,
    platformRole:ctx.profile?.platform_role||'Unassigned',
    moduleRole,name:String(self?.display_name||'Signed user').slice(0,100),
    email:typeof who.email==='string'?who.email.trim().toLowerCase():'',
    overviewDirectory:Object.freeze(overviewDirectory),otDirectory:Object.freeze(otDirectory),employees});

 }
 /** Only a current signed, board-scoped server v2 capability can unlock Clock. */
 async attendanceCapability(boardId,access){
  if(!TT_LIVE_ATTENDANCE_WRITES_ACCEPTED)return false;
  try{
   const cap=await this.api.rpc('timetracker_attendance_capabilities',{p_board_id:boardId});
   return isRecord(cap)&&cap.mode==='ACTIVE'&&cap.contract==='tt-attendance-1'&&
    cap.canClock===true&&cap.actorId===access.userId&&
    cap.workspaceId===access.workspaceId&&cap.boardId===boardId;
  }catch{
   // Old or unaccepted backend, revoked role/session, and network failures are read-only.
   return false;
  }
 }
 async sharedReadSnapshot(boardId,access,internId=null,latePolicy=undefined){
  try{
   const response=await this.api.rpc('timetracker_shared_read_snapshot',{
    p_board_id:boardId,p_intern_id:internId
   });
   // The selected-intern read is independent of the regular snapshot loader.
   // Resolve the signed rules only after the shared read has authorized the intern.
   if(internId!==null&&latePolicy===undefined){
    latePolicy=await this.api.rpc('timetracker_late_policy_snapshot',{p_board_id:boardId})
     .then(raw=>projectTimeTrackerLatePolicy(raw,access),()=>null);
   }
   const result=projectTimeTrackerSharedRead(response,access,internId,latePolicy);
   await checkIdentity(this.auth,this.api,access,boardId);
   return result;
  }catch(error){
   if(/PGRST202|Could not find the function|Unexpected RPC timetracker_shared_read_snapshot/.test(String(error?.message||error))){
    if(internId!==null&&internId!==undefined)
     throw new Error('The signed shared OJT attendance read is not deployed. Apply supabase/migrations/20261127160000_cp_tt_shared_read_visibility.sql in Supabase, then refresh TimeTracker.');
    return null;
   }
   throw error;
  }
 }
 async snapshot(boardId,{clockOnly=false,nativeContext=null}={}){
  const access=await this.access(boardId,{nativeContext,includeDirectory:!clockOnly});
  const canManageOjt=['System Admin','IT Administrator'].includes(access.moduleRole);
  // Late rules label Late / On time / Flexible. A missing or denied read keeps
  // the standard 8:00 AM rule; it never blocks attendance.
  let shiftChanges=new Map();
  const latePolicyRead=clockOnly?Promise.resolve(null):
   this.api.rpc('timetracker_late_policy_snapshot',{p_board_id:boardId})
    .then(response=>projectTimeTrackerLatePolicy(response,access),()=>null)
    .then(policy=>{setTimeTrackerLatePolicy(policy);return policy;});
  // Issue independent, read-only RPCs together AFTER signed access verification.
  // Backend scope checks remain authoritative; identity is checked again below.
  const otRead=clockOnly?Promise.resolve(null):
   this.api.rpc('timetracker_ot_snapshot',{p_board_id:boardId})
    .then(response=>({response}),error=>({error}));
  const autoClockoutRead=this.api.rpc('timetracker_auto_clockout_snapshot',{p_board_id:boardId})
   .then(response=>({response}),error=>({error}));
  const clockRead=this.attendanceCapability(boardId,access);
  // CP-TT-CLOCKOUT-CONFIRM-01: optional. Absent before its migration, or after a failed read.
  const clockOutConfirmRead=clockOnly?Promise.resolve(null):
   this.api.rpc('timetracker_clockout_confirm_snapshot',{p_board_id:boardId})
    .then(response=>projectClockOutConfirmSnapshot(response,access),()=>null);
  let clockOutConfirm=projectOwnClockOutConfirm(null);
  // CP-TT-HOLIDAYS-01: optional. Built-in national list before its migration or after a failed read.
  const holidaysRead=clockOnly?Promise.resolve(null):
   this.api.rpc('timetracker_holidays_snapshot',{p_board_id:boardId})
    .then(response=>projectTimeTrackerHolidays(response,access),()=>null);
  // Department is a signed, workspace-scoped employee record, not a browser field.
  // A missing deployment leaves Clock In unavailable rather than guessing.
  const catalogRead=!clockOnly&&canManageOjt?
   this.api.rpc('timetracker_department_catalog_snapshot',{p_board_id:boardId})
    .then(response=>({response}),error=>({error})):Promise.resolve(null);
  const employeeDepartmentsRead=!clockOnly&&canManageOjt?
   this.api.rpc('timetracker_employee_department_directory_snapshot',{p_board_id:boardId})
    .then(response=>({response}),error=>({error})):Promise.resolve(null);
  const departmentRead=this.api.rpc('timetracker_employee_department_for_clock',{
   p_board_id:boardId
  }).then(response=>({response}),error=>({error}));
  // Start independent signed history reads now instead of serializing them
  // behind Clock capability, department, OT and attendance-state requests.
  const designatedSharedOjt=access.userId===TIMETRACKER_SHARED_OJT_USER_ID;
  const ojtAdminRead=!clockOnly&&canManageOjt?
   this.api.rpc('timetracker_ojt_admin_snapshot',{p_board_id:boardId})
    .then(response=>({response}),error=>({error})):Promise.resolve(null);
  const ojtAttendanceRead=!clockOnly&&canManageOjt?
   this.api.rpc('timetracker_ojt_admin_attendance',{p_board_id:boardId})
    .then(response=>({response}),error=>({error})):Promise.resolve(null);
  // Every role without full attendance access gets the signed workspace-wide read view.
  const publicReader=!designatedSharedOjt&&TT_SHARED_READ_ROLES.includes(access.moduleRole);
  const sharedReadRequest=!clockOnly&&publicReader?
   latePolicyRead.then(policy=>this.sharedReadSnapshot(boardId,access,null,policy))
    .then(response=>({response}),error=>({error})):Promise.resolve(null);
  // HR already has full attendance access, but is neither an OJT administrator
  // nor a public shared reader. Reuse the existing signed read only for intern
  // rows so HR's Log, Reports and counts include OJT sessions without changing
  // its existing attendance projection or administrative capabilities.
  const ojtPeerReader=access.moduleRole==='HR';
  const ojtPeerRequest=!clockOnly&&ojtPeerReader?
   latePolicyRead.then(policy=>this.sharedReadSnapshot(boardId,access,null,policy))
    .then(response=>({response}),error=>({error})):Promise.resolve(null);
  let raw=null,row=null;
  if(clockOnly){
   try{
    const response=await this.api.rpc('timetracker_clock_snapshot',{p_board_id:boardId});
    row=normalizeClockSnapshot(response,access,boardId);
    shiftChanges=projectShiftChanges(response.shiftChanges);
    clockOutConfirm=projectOwnClockOutConfirm(response.clockOutConfirm);
   }catch(error){
    // Keep the current Clock functional during a staged backend rollout. Only
    // a genuinely missing RPC falls back; permission, scope and data errors do not.
    if(!isMissingClockSnapshot(error))throw error;
    raw=await this.api.rpc('list_module_state',{p_module_id:moduleId});
    if(!Array.isArray(raw))deny('TimeTracker state API contract invalid');
    row=raw.find(x=>x?.state_key===stateKey&&x.scope==='shared');
   }
  }else{
   raw=await readTimeTrackerNativeStatePair(this.api,boardId);
   if(!Array.isArray(raw))deny('TimeTracker state API contract invalid');
   row=raw.find(x=>x?.state_key===stateKey&&x.scope==='shared');
  }
  if(row&&(!Number.isSafeInteger(Number(row.revision))||Number(row.revision)<1||
    typeof row.value!=='string'))deny('Invalid authoritative attendance revision');
  const latePolicy=await latePolicyRead;
  if(latePolicy)shiftChanges=latePolicy.shiftChanges;
  const records=projectOwnAttendance(row?row.value:{version:1,records:[]},access.userId,shiftChanges);
  const clockOutConfirmLog=await clockOutConfirmRead;
  if(clockOutConfirmLog)clockOutConfirm=clockOutConfirmLog.own;
  const overview=clockOnly?null:projectTimeTrackerOverview({
   value:row?row.value:{version:1,records:[]},
   directory:access.overviewDirectory,userId:access.userId,
   moduleRole:access.moduleRole,latePolicy
  });
  const withConfirm=log=>log?Object.freeze({...log,rows:withClockOutConfirm(log.rows,clockOutConfirmLog)}):log;
  const log=clockOnly?null:withConfirm(projectTimeTrackerLog({
   value:row?row.value:{version:1,records:[]},
   directory:access.overviewDirectory,userId:access.userId,
   moduleRole:access.moduleRole,latePolicy
  }));
  const otRow=clockOnly?null:raw.find(x=>x?.state_key==='timetracker.ot.v1'&&x.scope==='shared');
  let otRequests=clockOnly?[]:projectOwnOvertime(otRow?.value||{version:1,requests:[]},access.userId)
   .map(row=>Object.freeze({...row,ownerId:'cloud:'+access.userId,name:access.name}));
  let otAccess=Object.freeze({scope:'OWN_OT_ONLY',
   bootstrapApprover:false,manualOtManager:false,otContractActive:false,durationOtContractActive:false,exactPlacementOtContractActive:false,durationOtApprover:false,durationOtHrApprover:false,departmentOtApprover:false,otSelfApprover:false,otApprovalDepartments:Object.freeze([]),ojtInterns:Object.freeze([])});
  // The signed snapshot is the source of OT scope and manual-management capability.
  let otUnavailable=false;
  try{
   if(!clockOnly){
   const {response,error}=await otRead;
   if(error)throw error;
   if(!isRecord(response)||response.mode!=='ACTIVE'||
      response.actorId!==access.userId||response.workspaceId!==access.workspaceId||
      !['OWN_OT_ONLY','AUTHORIZED_WORKSPACE_TEAM'].includes(response.scope)||
      typeof response.bootstrapApprover!=='boolean'||
      (response.manualOtManager!==undefined&&typeof response.manualOtManager!=='boolean')||
      !Array.isArray(response.rows))
    deny('Signed OT snapshot identity, scope or schema mismatch');
   const durationOtContractActive=response.durationOtContract==='tt-duration-ot-1';
   const durationOtApprover=durationOtContractActive&&response.durationOtApprover===true;
   const durationOtHrApprover=durationOtApprover&&response.durationOtHrApprover===true;
   // Department heads hold OT approval through the signed authority roster, not
   // through a TimeTracker workspace role, so the role assertion below does not
   // apply to them. Their per-row capability is still decided by the server.
   const departmentOtApprover=durationOtApprover&&response.departmentOtApprover===true;
   const otSelfApprover=departmentOtApprover&&response.otSelfApprover===true;
   const otApprovalDepartments=departmentOtApprover&&Array.isArray(response.otApprovalDepartments)?
    Object.freeze(response.otApprovalDepartments
     .filter(d=>typeof d==='string'&&d.trim().length>=2&&d.trim().length<=60)
     .slice(0,100).map(d=>d.trim())):Object.freeze([]);
   if(durationOtApprover&&!departmentOtApprover&&
      !['HR','System Admin'].includes(access.moduleRole)&&access.platformRole!=='admin_general_manager')
    deny('Signed OT approver role does not match the TimeTracker workspace role');
   const manualOtManager=response.manualOtManager===true;
   // Administrative submission and review are separate signed capabilities.
   if(response.scope==='AUTHORIZED_WORKSPACE_TEAM'&&
      response.bootstrapApprover!==true&&!durationOtApprover&&!manualOtManager)
    deny('Team OT access is not authorized by the signed workspace role');
   const allowed=new Set((departmentOtApprover||manualOtManager?access.otDirectory:access.overviewDirectory).map(u=>'cloud:'+u.id));
   const projected=projectTimeTrackerOtRows(response.rows).filter(row=>
    row.ownerId==='cloud:'+access.userId||
    (response.scope==='AUTHORIZED_WORKSPACE_TEAM'&&
     (response.bootstrapApprover===true||
      ((durationOtApprover||manualOtManager)&&(allowed.has(row.ownerId)||row.isManual)))));
   otRequests=(durationOtApprover||manualOtManager)&&Array.isArray(response.ojtOvertime)?
    [...projected,...projectTimeTrackerOtRows(response.ojtOvertime)]:projected;
   // Active interns for the System Admin / HR OT employee picker.
   const ojtInterns=(durationOtApprover||manualOtManager)&&Array.isArray(response.ojtInterns)?
    Object.freeze(response.ojtInterns.filter(i=>isRecord(i)&&uuid.test(i.id||'')&&
     typeof i.name==='string'&&i.name.trim().length>=2&&i.name.length<=100)
     .slice(0,2000).map(i=>Object.freeze({id:i.id,name:i.name.trim()}))):Object.freeze([]);
   otAccess=Object.freeze({scope:response.scope,
    bootstrapApprover:response.bootstrapApprover,
    manualOtManager,otContractActive:true,durationOtContractActive,
    exactPlacementOtContractActive:durationOtContractActive&&response.exactPlacementOtContract==='tt-ot-exact-placement-1',
    durationOtApprover,durationOtHrApprover,
    departmentOtApprover,otSelfApprover,otApprovalDepartments,ojtInterns});
   }
  }catch(error){
   // Only missing RPC is an expected predeployment state. All other errors
   // reject instead of silently substituting potentially stale authority.
   const msg=String(error?.message||error);
   // CP-TT-OT-SNAPSHOT-PERF-01: a slow or overloaded OT read must not hide
   // attendance. The own-OT-only defaults above grant no authority.
   if(timeTrackerReadTimedOut(error))otUnavailable=true;
   else if(!/PGRST202|Could not find the function|Unexpected RPC timetracker_ot_snapshot/.test(msg))
    throw error;
  }
  let autoClockout=null;
  let autoClockoutUnavailable=false;
  try{
   const {response,error}=await autoClockoutRead;
   if(error)autoClockoutUnavailable=true;
   else if(!isRecord(response)||response.mode!=='ACTIVE'||
      response.contract!=='tt-auto-clockout-1'||
      response.actorId!==access.userId||response.workspaceId!==access.workspaceId||
      response.boardId!==boardId)autoClockoutUnavailable=true;
   else if(response.session!==null){
    const session=response.session;
    const active=records.find(x=>x.status==='Active');
    if(!isRecord(session)||!active||session.recordId!==active.id||
       !['MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR'].includes(session.status)||
       (session.clockInAt!=null&&
        (!safeTime(session.clockInAt)||Date.parse(session.clockInAt)!==Date.parse(active.clockIn)))||
       !safeTime(session.thresholdAt)||
       (session.graceDeadlineAt!=null&&!safeTime(session.graceDeadlineAt))||
       (session.overtimeCutoffAt!=null&&!safeTime(session.overtimeCutoffAt))||
       (session.scheduledClockOutAt!=null&&!safeTime(session.scheduledClockOutAt))||
       (session.pendingAt!=null&&!safeTime(session.pendingAt))||
       (session.nextAt!=null&&!safeTime(session.nextAt))||
       (session.status==='PENDING_GPS'&&
        (!safeTime(session.scheduledClockOutAt)||!safeTime(session.pendingAt)||
         !['nine_hour_threshold_grace_expired','approved_overtime_ended'].includes(session.clockOutReason))))
     autoClockoutUnavailable=true;
    else autoClockout=Object.freeze({
     recordId:session.recordId,status:session.status,
     thresholdAt:session.thresholdAt,
     graceStartedAt:safeTime(session.graceStartedAt)?session.graceStartedAt:null,
     graceDeadlineAt:safeTime(session.graceDeadlineAt)?session.graceDeadlineAt:null,
     overtimeCutoffAt:safeTime(session.overtimeCutoffAt)?session.overtimeCutoffAt:null,
     scheduledClockOutAt:safeTime(session.scheduledClockOutAt)?session.scheduledClockOutAt:null,
     pendingAt:safeTime(session.pendingAt)?session.pendingAt:null,
     nextAt:safeTime(session.nextAt)?session.nextAt:null,
     lastEvaluatedAt:safeTime(session.lastEvaluatedAt)?session.lastEvaluatedAt:null,
     clockOutReason:typeof session.clockOutReason==='string'?session.clockOutReason:null
    });
   }
  }catch{
   autoClockoutUnavailable=true;
  }
  const attendanceWritesAccepted=await clockRead;
  const departmentReply=await departmentRead;
  let employeeDepartment=null;
  if(!departmentReply.error){
   const response=departmentReply.response;
   if(!isRecord(response)||response.contract!=='tt-department-1'||
      response.actorId!==access.userId||response.workspaceId!==access.workspaceId||
      response.boardId!==boardId||
      (response.department!==null&&!validTimeTrackerDepartmentName(response.department)))
    deny('Signed employee department contract invalid');
   employeeDepartment=response.department;
  }else if(!/PGRST202|Could not find the function|Unexpected RPC timetracker_employee_department_for_clock/
    .test(String(departmentReply.error?.message||departmentReply.error))){
   // No stale/fabricated department after a failed authenticated read.
   deny('Signed employee department lookup unavailable');
  }
  let departmentCatalog=null;
  const catalogReply=await catalogRead;
  if(catalogReply&&!catalogReply.error){
   try{departmentCatalog=projectTimeTrackerDepartmentCatalog(catalogReply.response,access);}
   catch{/* Invalid optional catalog cannot affect Clock, but disables editing. */}
  }
  let employees=access.employees;
  const employeeDepartments=await employeeDepartmentsRead;
  if(employees&&employeeDepartments&&!employeeDepartments.error){
   try{employees=projectTimeTrackerEmployeeDepartments(employees,employeeDepartments.response);}
   catch{/* Optional directory corruption cannot block an employee's Clock. */}
  }
  // Optional OJT feature detection uses the already-verified native session.
  // Ordinary TimeTracker snapshots must remain compatible with older backends.
  let ojtRoster=null,ojtAdmin=null,ojtAdminAttendance=null;
  if(designatedSharedOjt){
   try{
    const signedRoster=projectOjtRoster(
     await this.api.rpc('timetracker_ojt_roster',{p_board_id:boardId}),access);
    // An unconfigured shared account cannot use ordinary Employee Clock.
    ojtRoster=signedRoster.mode==='PERSONAL'?
     {mode:'SETUP_REQUIRED',interns:[]} : signedRoster;
   }catch(error){
    if(!/PGRST202|Could not find the function|Unexpected RPC timetracker_ojt_roster/.test(String(error?.message||error)))throw error;
    // Clear front-end-only error state, not an invented signed server roster.
    ojtRoster={mode:'SERVICE_UNAVAILABLE',interns:[]};
   }
  }
  if(!clockOnly&&canManageOjt){
   try{
    const adminReply=await ojtAdminRead;
    if(adminReply.error)throw adminReply.error;
    ojtAdmin=projectOjtAdmin(adminReply.response,access);
    const attendanceReply=await ojtAttendanceRead;
    if(attendanceReply.error)throw attendanceReply.error;
    ojtAdminAttendance=projectOjtAdminAttendance(attendanceReply.response,access);
   }catch(error){
    if(!/PGRST202|Could not find the function|Unexpected RPC timetracker_ojt_/.test(String(error?.message||error)))throw error;
   }
  }
  let sharedRead=null;
  if(!clockOnly&&publicReader){
   const sharedReply=await sharedReadRequest;
   if(sharedReply.error)throw sharedReply.error;
   sharedRead=sharedReply.response;
   if(sharedRead){
    sharedRead=Object.freeze({...sharedRead,log:withConfirm(sharedRead.log)});
    // Preserve existing signed own-row capabilities; peer rows are read-only.
    const byId=new Map(sharedRead.overtime.map(r=>[r.id,r]));
    for(const request of otRequests)byId.set(request.id,request);
    otRequests=[...byId.values()];
   }
  }
  let ojtSharedAttendance=null,ojtPeerReadUnavailable=false;
  if(!clockOnly&&ojtPeerReader){
   // A failed intern read never blocks HR's existing full attendance view.
   const reply=await ojtPeerRequest;
   ojtPeerReadUnavailable=!!reply.error||!Array.isArray(reply.response?.internAttendance);
   ojtSharedAttendance=reply.error?null:reply.response?.internAttendance||null;
  }
  await checkIdentity(this.auth,this.api,access,boardId);
  return {status:'VERIFIED_READ',clockOnly:clockOnly===true,sharedRead,ojtSharedAttendance,ojtPeerReadUnavailable,
   access:{...access,...otAccess,
    attendanceWritesAccepted:designatedSharedOjt?false:attendanceWritesAccepted,
    employeeDepartment,employees,departmentCatalog,latePolicy,shiftChanges},
   ojtRoster,ojtAdmin,ojtAdminAttendance,
   records,otRequests,otUnavailable,autoClockout,autoClockoutUnavailable,clockOutConfirm,
   holidays:clockOnly?null:(await holidaysRead)||builtinTimeTrackerHolidays(),
   // Public Overview: everyone's attendance today, read-only, for non-admin roles.
   overview:mergeTimeTrackerOjtOverview(sharedRead?.overview||overview,
    ojtAdminAttendance?.records||sharedRead?.internAttendance||ojtSharedAttendance||[]),log,
   revision:row?Number(row.revision):0,active:records.find(x=>x.status==='Active')||null};
 }
 async changeShift(boardId,actor,workspace,time,geo){
  const access=await this.access(boardId,{includeDirectory:false});
  if(access.userId!==actor||access.workspaceId!==workspace||access.userId===TIMETRACKER_SHARED_OJT_USER_ID||
   geo?.source!=='browser-geolocation'||geo.status!=='captured'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
   deny('Invalid shift request. Refresh attendance.');
  const day=new Date(Date.now()+TT_PHT_OFFSET_MS).toISOString().slice(0,10);
  const expected=new Date(day+'T'+time+':00+08:00');
  if(expected.getTime()<=Date.now())deny('Choose a future time today in Philippine time.');
  await checkIdentity(this.auth,this.api,access,boardId);
  const receipt=await this.api.rpc('timetracker_change_shift',{
   p_board_id:boardId,p_actor_id:actor,p_expected_at:expected.toISOString(),
   p_captured_at:geo.capturedAt,p_latitude:geo.latitude,p_longitude:geo.longitude,p_accuracy:geo.accuracy
  },{retryUnauthorized:false});
  if(receipt?.actorId!==actor||receipt.workspaceId!==workspace||Date.parse(receipt.expectedAt)!==expected.getTime())
   deny('Shift could not be verified. Refresh before retrying.');
 }
 /** CP-TT-CHANGE-SHIFT-02: set today's changed shift aside; the next clock-in uses the regular rule. */
 async useRegularShift(boardId,actor,workspace){
  const access=await this.access(boardId,{includeDirectory:false});
  if(access.userId!==actor||access.workspaceId!==workspace||access.userId===TIMETRACKER_SHARED_OJT_USER_ID)
   deny('Invalid shift request. Refresh attendance.');
  const receipt=await this.api.rpc('timetracker_use_regular_shift',{p_board_id:boardId,p_actor_id:actor},{retryUnauthorized:false});
  if(receipt?.actorId!==actor||receipt.workspaceId!==workspace||receipt.shift!=='regular')
   deny('Regular shift could not be confirmed. Refresh before retrying.');
 }
 /** Set (or clear, rule=null) one employee's late rule, then verify by signed readback. */
 async setLateRule(boardId,userId,rule){
  const access=await this.access(boardId);
  if(!['System Admin','IT Administrator','HR'].includes(access.moduleRole)||!uuid.test(userId||'')||
     (rule!==null&&!['standard','extended','flexible'].includes(rule)))
   deny('TimeTracker late rule administration required');
  await checkIdentity(this.auth,this.api,access,boardId);
  const receipt=await this.api.rpc('timetracker_late_policy_set',{p_board_id:boardId,p_target_user_id:userId,p_rule:rule},
   {retryUnauthorized:false});
  if(!isRecord(receipt)||receipt.contract!=='tt-late-policy-set-1'||receipt.actorId!==access.userId||
     receipt.workspaceId!==access.workspaceId||receipt.targetUserId!==userId||receipt.override!==rule)
   deny('Late rule receipt is unverified; refresh before retrying');
  const policy=projectTimeTrackerLatePolicy(
   await this.api.rpc('timetracker_late_policy_snapshot',{p_board_id:boardId}),access);
  if(!policy||policy.byUser.get(userId)?.override!==rule)deny('Late rule update could not be verified; refresh before retrying');
  setTimeTrackerLatePolicy(policy);
  return policy;
 }
 /** Signed directory-only refresh; never reads or writes attendance state. */
 async employeeDirectory(boardId){
  const access=await this.access(boardId);
  if(!canViewTimeTrackerEmployees(access)||!access.employees)
   deny('TimeTracker administrator directory required');
  const [department,catalog]=await Promise.all([
   this.api.rpc('timetracker_employee_department_directory_snapshot',{p_board_id:boardId}),
   this.api.rpc('timetracker_department_catalog_snapshot',{p_board_id:boardId})
  ]);
  const employees=projectTimeTrackerEmployeeDepartments(access.employees,department);
  const departmentCatalog=projectTimeTrackerDepartmentCatalog(catalog,access);
  await checkIdentity(this.auth,this.api,access,boardId);
  return Object.freeze({userId:access.userId,workspaceId:access.workspaceId,boardId,
   moduleRole:access.moduleRole,employees,departmentCatalog,
   // Preserve the complete signed assignment snapshot, not the module-filtered roster.
   departmentReference:department,overviewDirectory:access.overviewDirectory});
 }
 /** A fresh independently guarded bootstrap read; no Team information for normal users. */
 async teamDirectory(boardId){
  const access=await this.access(boardId);
  const bootstrap=await this.api.rpc('apsyntra_role_is_bootstrap');
  if(bootstrap!==true)deny('Bootstrap Team Directory authorization required');
  const response=await this.api.rpc('timetracker_team_directory_snapshot',{
   p_workspace_id:access.workspaceId
  });
  const directory=projectTimeTrackerTeamDirectory(response,{
   workspaceId:access.workspaceId,actorId:access.userId
  });
  let departmentSnapshot=null;
  try{
   departmentSnapshot=await this.api.rpc('timetracker_employee_department_directory_snapshot',{
    p_board_id:boardId
   });
  }catch(err){
   if(!/PGRST202|Could not find the function|Unexpected RPC timetracker_employee_department_directory_snapshot/
     .test(String(err?.message||err)))throw err;
   // Missing migration: Team remains readable but assignment editing is disabled.
  }
  const result=projectTimeTrackerTeamDepartments(directory,departmentSnapshot,{boardId});
  await checkIdentity(this.auth,this.api,access,boardId);
  if(await this.api.rpc('apsyntra_role_is_bootstrap')!==true)
   deny('Bootstrap authorization changed during Team Directory read');
  return result;
 }
 /** One admin-controlled department change; no optimistic update. */
 async assignTeamDepartment(boardId,userId,department){
  if(!uuid.test(userId||'')||!validTimeTrackerDepartmentName(department))
   deny('Valid employee and department required');
  const before=await this.teamDirectory(boardId);
  if(!before.departmentsReady)deny('Department management is not deployed');
  const member=before.members.find(m=>m.id===userId);
  if(!member||member.status!=='Active'||member.role==='Unassigned')
   deny('Only active TimeTracker members can be assigned');
  const receipt=await this.api.rpc('timetracker_employee_department_set',{
   p_board_id:boardId,p_target_user_id:userId,p_department:department
  });
  if(!isRecord(receipt)||receipt.contract!=='tt-department-set-1'||
     receipt.actorId!==before.actorId||receipt.workspaceId!==before.workspaceId||
     receipt.targetUserId!==userId||receipt.department!==department)
   deny('Signed department update receipt invalid');
  const after=await this.teamDirectory(boardId);
  if(after.members.find(m=>m.id===userId)?.department!==department)
   deny('Department update could not be verified after saving');
  return after;
 }
 /** Administrator-only department mutation with a fresh signed read-back. */
 /** Minimize post-save latency: reuse the signed actor/roster already on screen.
  * The write RPC independently authorizes the actor; two readbacks verify the outcome.
  */
 async assignEmployeeDepartment(boardId,userId,department,{verifiedAccess=null}={}){
  const access=verifiedAccess||await this.access(boardId);
  if(access?.boardId!==boardId||!uuid.test(access?.userId||'')||
     !uuid.test(access?.workspaceId||'')||
     !['System Admin','IT Administrator'].includes(access.moduleRole))
   deny('TimeTracker administrator authorization required');
  if(!uuid.test(userId||'')||!validTimeTrackerDepartmentName(department)||
     !access.employees?.members?.some(member=>member.id===userId))
   deny('Active employee and valid department required');
  // The signed catalog from the current page is used for presentation only.
  // The backend validates current membership again in the same write transaction.
  await checkIdentity(this.auth,this.api,access,boardId);
  const receipt=await this.api.rpc('timetracker_employee_department_set',{
   p_board_id:boardId,p_target_user_id:userId,p_department:department
  },{retryUnauthorized:false});
  if(!isRecord(receipt)||receipt.contract!=='tt-department-set-1'||
     receipt.actorId!==access.userId||receipt.workspaceId!==access.workspaceId||
     receipt.targetUserId!==userId||receipt.department!==department)
   deny('Department write receipt is unverified; refresh before retrying');
  // Concurrent signed readbacks replace the previous full TimeTracker reload.
  const [snapshot,catalogSnapshot]=await Promise.all([
   this.api.rpc('timetracker_employee_department_directory_snapshot',{p_board_id:boardId}),
   this.api.rpc('timetracker_department_catalog_snapshot',{p_board_id:boardId})
  ]);
  const employees=projectTimeTrackerEmployeeDepartments(access.employees,snapshot);
  const catalog=projectTimeTrackerDepartmentCatalog(catalogSnapshot,access);
  if(employees.members.find(m=>m.id===userId)?.department!==department||
     !catalog.departments.some(row=>row.name===department))
   deny('Department update could not be verified; refresh before retrying');
  await checkIdentity(this.auth,this.api,access,boardId);
  return Object.freeze({...employees,departmentCatalog:catalog});
 }
 /** Signed and audited catalog mutations. Never optimistically change roster state. */
 async mutateDepartmentCatalog(boardId,{action,departmentId=null,name=null,expectedRevision,expectedCount=null}={}){
  const access=await this.access(boardId);
  if(!['System Admin','IT Administrator'].includes(access.moduleRole))
   deny('TimeTracker administrator department management required');
  if(!['add','rename','delete'].includes(action)||
     !Number.isSafeInteger(expectedRevision)||expectedRevision<1||
     (action==='add'&&departmentId!==null)||
     (action!=='add'&&!uuid.test(departmentId||''))||
     (action!=='delete'&&!validTimeTrackerDepartmentName(name))||
     (action==='delete'&&(!Number.isSafeInteger(expectedCount)||expectedCount<0)))
   deny('Invalid department management request');
  await checkIdentity(this.auth,this.api,access,boardId);
  const before=projectTimeTrackerDepartmentCatalog(
   await this.api.rpc('timetracker_department_catalog_snapshot',{p_board_id:boardId}),access);
  if(before.revision!==expectedRevision)
   deny('Department list changed; refresh Employees');
  const current=action==='add'?null:before.departments.find(d=>d.id===departmentId);
  if(action!=='add'&&!current)deny('Department no longer exists');
  if(action==='delete'&&current.assignedCount!==expectedCount)
   deny('Assigned employee count changed; refresh and reconfirm deletion');
  if(action==='add'&&before.departments.some(d=>d.name.toLocaleLowerCase()===name.toLocaleLowerCase()))
   deny('Department already exists');
  const result=await this.api.rpc('timetracker_department_catalog_mutate',{
   p_board_id:boardId,p_action:action,p_department_id:departmentId,
   p_name:action==='delete'?null:name,p_expected_revision:expectedRevision,
   p_expected_count:action==='delete'?expectedCount:null
  },{retryUnauthorized:false});
  if(!isRecord(result)||result.contract!=='tt-department-catalog-mutate-1'||
     result.actorId!==access.userId||result.workspaceId!==access.workspaceId||
     result.boardId!==boardId||result.action!==action||!uuid.test(result.departmentId||'')||
     Number(result.revision)!==expectedRevision+1||
     !Number.isSafeInteger(Number(result.affectedEmployees))||
     (action!=='add'&&result.departmentId!==departmentId)||
     (action==='delete'&&Number(result.affectedEmployees)!==expectedCount))
   deny('Department write receipt unverified; refresh before retrying');
  await checkIdentity(this.auth,this.api,access,boardId);
  const after=projectTimeTrackerDepartmentCatalog(
   await this.api.rpc('timetracker_department_catalog_snapshot',{p_board_id:boardId}),access);
  const row=after.departments.find(d=>d.id===result.departmentId);
  if(after.revision!==Number(result.revision)||
     (action==='delete'?row!==undefined:row?.name!==name))
   deny('Catalog change not verified after saving; refresh Employees');
  return after;
 }
 /** Read privileged signed attendance coordinates without exposing raw module state. */
 async gpsEvidence(boardId,{from,to,userId=null}={}){
  const access=await this.access(boardId);
  const bootstrap=await this.api.rpc('apsyntra_role_is_bootstrap');
  if(bootstrap!==true&&(!TT_LOG_GPS_ROLES.includes(access.moduleRole)||access.userId===TIMETRACKER_SHARED_OJT_USER_ID))
   deny('TimeTracker GPS evidence access requires an individual TimeTracker workspace role');
  const day=/^\d{4}-(0[1-9]|1[0-2])-([0-3]\d)$/;
  if(!day.test(from||'')||!day.test(to||''))
   deny('Valid GPS date range required');
  if(userId!==null&&!uuid.test(userId))
   deny('GPS employee filter invalid');
  const payload=await this.api.rpc('timetracker_gps_snapshot',{
   p_board_id:boardId,p_from:from,p_to:to,p_user_id:userId
  });
  const data=validateTimeTrackerGps(payload,{
   userId:access.userId,workspaceId:access.workspaceId,boardId
  });
  await checkIdentity(this.auth,this.api,access,boardId);
  const fresh=await this.access(boardId);
  const freshBootstrap=await this.api.rpc('apsyntra_role_is_bootstrap');
  if(freshBootstrap!==true&&!TT_LOG_GPS_ROLES.includes(fresh.moduleRole))
   deny('GPS authorization was revoked during the request');
  return data;
 }
 /** CP-TT-GEOFENCE-01: the enforced clock-in sites and who is pinned to them.
  * Every TimeTracker member may read it; only the snapshot's canManage flag
  * (decided by the server) unlocks the editing RPCs below. */
 async geofence(boardId){
  const access=await this.access(boardId);
  const result=await this.api.rpc('timetracker_geofence_snapshot',{p_board_id:boardId});
  if(!isRecord(result)||result.contract!=='tt-geofence-1'||
     result.actorId!==access.userId||result.workspaceId!==access.workspaceId||
     result.boardId!==boardId||!Array.isArray(result.sites)||
     !Array.isArray(result.assignments)||!Array.isArray(result.myAssignments)||
     typeof result.canManage!=='boolean'||typeof result.enforced!=='boolean')
   deny('Signed geofence snapshot identity or schema mismatch');
  const site=x=>isRecord(x)&&uuid.test(x.id||'')&&typeof x.name==='string'&&
   ['office','field'].includes(x.kind)&&
   Number.isFinite(Number(x.latitude))&&Math.abs(Number(x.latitude))<=90&&
   Number.isFinite(Number(x.longitude))&&Math.abs(Number(x.longitude))<=180&&
   Number.isInteger(Number(x.radiusM))&&Number(x.radiusM)>=50&&Number(x.radiusM)<=50000;
  if(!result.sites.every(site))deny('Signed geofence site contract invalid');
  return Object.freeze({...result,
   sites:Object.freeze(result.sites.map(x=>Object.freeze({
    id:x.id,name:String(x.name).slice(0,80),kind:x.kind,
    latitude:Number(x.latitude),longitude:Number(x.longitude),
    radiusM:Number(x.radiusM),enabled:x.enabled===true,
    assignedCount:Number(x.assignedCount)||0}))),
   assignments:Object.freeze(result.assignments.filter(isRecord).map(x=>Object.freeze({
    userId:String(x.userId||''),name:String(x.name||'').slice(0,100),
    workLocation:String(x.workLocation||''),siteId:String(x.siteId||''),
    siteName:String(x.siteName||'').slice(0,80)}))),
   myAssignments:Object.freeze(result.myAssignments.filter(isRecord).map(x=>Object.freeze({
    workLocation:String(x.workLocation||''),siteName:String(x.siteName||'').slice(0,80),
    latitude:Number(x.latitude),longitude:Number(x.longitude),
    radiusM:Number(x.radiusM)})))});
 }
 /** Create or update one site. The server re-checks the caller's authority. */
 async geofenceSiteSet(boardId,{id=null,name,kind,latitude,longitude,radiusM,enabled=true}={}){
  const access=await this.access(boardId);
  if(id!==null&&!uuid.test(id))deny('Geofence site id invalid');
  const label=String(name??'').trim();
  if(label.length<2||label.length>80)deny('Give the site a name of 2 to 80 characters');
  if(!['office','field'].includes(kind))deny('Choose Office or Field works');
  const lat=Number(latitude),lon=Number(longitude),radius=Number(radiusM);
  if(!Number.isFinite(lat)||Math.abs(lat)>90)deny('Latitude must be between -90 and 90');
  if(!Number.isFinite(lon)||Math.abs(lon)>180)deny('Longitude must be between -180 and 180');
  if(!Number.isInteger(radius)||radius<50||radius>50000)
   deny('Radius must be a whole number of metres between 50 and 50000');
  await checkIdentity(this.auth,this.api,access,boardId);
  return this.api.rpc('timetracker_geofence_site_set',{
   p_board_id:boardId,p_site_id:id,p_name:label,p_kind:kind,
   p_latitude:lat,p_longitude:lon,p_radius_m:radius,p_enabled:enabled===true});
 }
 async geofenceSiteDelete(boardId,siteId){
  const access=await this.access(boardId);
  if(!uuid.test(siteId||''))deny('Geofence site id invalid');
  await checkIdentity(this.auth,this.api,access,boardId);
  return this.api.rpc('timetracker_geofence_site_delete',{
   p_board_id:boardId,p_site_id:siteId});
 }
 /** CP-TT-HOLIDAYS-01: the HR holiday list, re-read after a change. */
 async holidays(boardId){
  const access=await this.access(boardId);
  const model=projectTimeTrackerHolidays(await this.api.rpc('timetracker_holidays_snapshot',{p_board_id:boardId}),access);
  if(!model)deny('Holiday list is unverified; refresh attendance');
  return model;
 }
 /** Add (id null) or change a holiday. HR and System Admin only; the server decides. */
 async holidaySave(boardId,{id=null,day,name,kind,siteId=null,source='',reason=''}={}){
  const access=await this.access(boardId);
  if(id!==null&&!uuid.test(id))deny('Holiday id invalid');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day||''))deny('Choose the holiday date');
  const label=String(name??'').trim();
  if(label.length<2||label.length>120)deny('Give the holiday a name of 2 to 120 characters');
  if(!['regular','special_non_working','special_working'].includes(kind))deny('Choose the holiday type');
  if(siteId!==null&&!uuid.test(siteId))deny('Choose National or an office');
  if(String(source).length>300||String(reason).length>500)deny('Source or reason is too long');
  await checkIdentity(this.auth,this.api,access,boardId);
  return this.api.rpc('timetracker_holiday_save',{p_board_id:boardId,p_id:id,p_day:day,p_name:label,
   p_kind:kind,p_site_id:siteId,p_source:String(source).trim()||null,p_reason:String(reason).trim()||null});
 }
 async holidayDelete(boardId,id,reason=''){
  const access=await this.access(boardId);
  if(!uuid.test(id||''))deny('Holiday id invalid');
  if(String(reason).length>500)deny('Reason is too long');
  await checkIdentity(this.auth,this.api,access,boardId);
  return this.api.rpc('timetracker_holiday_delete',{p_board_id:boardId,p_id:id,p_reason:String(reason).trim()||null});
 }
 /** siteId null clears the pin for that work location. */
 async geofenceAssign(boardId,userId,workLocation,siteId=null){
  const access=await this.access(boardId);
  if(!uuid.test(userId||''))deny('Choose an employee');
  if(!['Office-Base Duty','Local Field Works'].includes(workLocation))
   deny('Assignments cover Office-Base Duty and Local Field Works only');
  if(siteId!==null&&!uuid.test(siteId))deny('Geofence site id invalid');
  await checkIdentity(this.auth,this.api,access,boardId);
  return this.api.rpc('timetracker_geofence_assign',{
   p_board_id:boardId,p_user_id:userId,p_work_location:workLocation,p_site_id:siteId});
 }
 /** Read selected full attendance records for the System Admin editor only. */
 async attendanceAdminRecords(boardId,recordIds=[]){
  const access=await this.access(boardId);
  if(!['System Admin','IT Administrator','HR'].includes(access.moduleRole))deny('TimeTracker administrator attendance management required');
  if(!Array.isArray(recordIds)||recordIds.length<1||recordIds.length>100||
     recordIds.some(id=>!uuid.test(id))||new Set(recordIds).size!==recordIds.length)
   deny('Attendance record selection is invalid');
  await checkIdentity(this.auth,this.api,access,boardId);
  const result=await this.api.rpc('timetracker_attendance_admin_snapshot',{
   p_board_id:boardId,p_record_ids:recordIds
  });
  if(!isRecord(result)||result.mode!=='ACTIVE'||result.contract!=='tt-attendance-admin-1'||
     result.actorId!==access.userId||result.workspaceId!==access.workspaceId||
     result.boardId!==boardId||!Number.isSafeInteger(Number(result.revision))||
     Number(result.revision)<1||!Array.isArray(result.records)||
     result.records.length!==recordIds.length||!Array.isArray(result.directory))
   deny('TimeTracker administrator attendance snapshot is unverified');
  const returned=new Set(result.records.map(record=>record?.id));
  if(recordIds.some(id=>!returned.has(id)))deny('Attendance snapshot did not return every selected record');
  const directory=result.directory.map(member=>{
   if(!isRecord(member)||!uuid.test(member.id||'')||
      typeof member.displayName!=='string'||member.displayName.length>120)
    deny('TimeTracker administrator employee directory is invalid');
   return Object.freeze({id:member.id,displayName:member.displayName});
  });
  const records=result.records.map(record=>{
   if(!isRecord(record)||!uuid.test(record.id||'')||
      typeof record.ownerId!=='string'||!record.ownerId.startsWith('cloud:')||
      !isRecord(record.clockIn)||!safeTime(record.clockIn.timestamp))
    deny('TimeTracker administrator attendance record is invalid');
   return record;
  });
  await checkIdentity(this.auth,this.api,access,boardId);
  return Object.freeze({revision:Number(result.revision),records:Object.freeze(records),
   directory:Object.freeze(directory),actorId:access.userId,workspaceId:access.workspaceId,boardId});
 }
 /** Atomic compare-and-swap edit/delete. A lost response must be reconciled by a fresh read. */
 async manualClockInCapability(boardId){
  const access=await this.access(boardId);
  if(!TT_ATTENDANCE_MANAGER_ROLES.includes(access.moduleRole))deny('System Admin or HR attendance management required');
  const response=await this.api.rpc('timetracker_attendance_admin_create_capability',{p_board_id:boardId});
  if(!isRecord(response)||response.contract!=='tt-admin-attendance-capability-3'||
     response.actorId!==access.userId||response.workspaceId!==access.workspaceId||
     response.boardId!==boardId||typeof response.activeReady!=='boolean'||
     response.historicalReady!==true||
     !['active','suspended','invalid'].includes(response.schedulerMode)||
     response.activeReady!==(response.schedulerMode==='active'))
   deny('Manual attendance capability is unverified');
  await checkIdentity(this.auth,this.api,access,boardId);
  return Object.freeze({activeReady:response.activeReady,
   historicalReady:response.historicalReady,schedulerMode:response.schedulerMode});
 }
 async createManualClockIn(boardId,entry,expectedRevision){
  const access=await this.access(boardId);
  if(!TT_ATTENDANCE_MANAGER_ROLES.includes(access.moduleRole)||entry?.employeeType!=='regular'||
     entry.status!=='active'||entry.clockOutAt!==null||entry.clockOutMode!==null||
     !uuid.test(entry.employeeId||'')||!safeTime(entry.clockInAt)||
     !TT_LOCATIONS.includes(entry.location)||typeof entry.reason!=='string'||
     !entry.reason.trim()||entry.reason.length>500||
     !Number.isSafeInteger(expectedRevision)||expectedRevision<1)
   deny('Invalid System Admin or HR manual clock-in request');
  const capability=await this.manualClockInCapability(boardId);
  if(capability.activeReady!==true)
   deny('Regular employee auto clock-out is not active; today’s manual clock-in is unavailable');
  await checkIdentity(this.auth,this.api,access,boardId);
  const result=await this.api.rpc('timetracker_attendance_admin_create',{
   p_board_id:boardId,p_employee_id:entry.employeeId,p_clock_in_at:entry.clockInAt,
   p_location:entry.location,p_work_note:entry.workNote,p_reason:entry.reason,
   p_expected_revision:expectedRevision
  },{retryUnauthorized:false});
  if(!isRecord(result)||result.mode!=='COMMITTED'||result.contract!=='tt-admin-clockin-1'||
     result.actorId!==access.userId||result.workspaceId!==access.workspaceId||
     result.boardId!==boardId||result.employeeId!==entry.employeeId||
     !uuid.test(result.recordId||'')||!Number.isSafeInteger(Number(result.revision))||
     Number(result.revision)<=expectedRevision||!safeTime(result.committedAt))
   deny('Manual clock-in receipt is unverified; refresh before retrying');
  await checkIdentity(this.auth,this.api,access,boardId);
  return Object.freeze({recordId:result.recordId,revision:Number(result.revision)});
 }
 async createHistoricalAttendance(boardId,entry,expectedRevision,requestId){
  const access=await this.access(boardId);
  if(!TT_ATTENDANCE_MANAGER_ROLES.includes(access.moduleRole)||entry?.employeeType!=='regular'||
     entry.status!=='completed'||!uuid.test(entry.employeeId||'')||
     typeof entry.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)||
     !safeTime(entry.clockInAt)||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(entry.clockInAt))!==entry.date||!['standard','actual'].includes(entry.clockOutMode)||
     (entry.clockOutMode==='standard'&&entry.clockOutAt!==null)||
     (entry.clockOutMode==='actual'&&(!safeTime(entry.clockOutAt)||
       Date.parse(entry.clockOutAt)<=Date.parse(entry.clockInAt)))||
     !TT_LOCATIONS.includes(entry.location)||typeof entry.reason!=='string'||
     !entry.reason.trim()||entry.reason.length>500||!uuid.test(requestId||'')||
     !Number.isSafeInteger(expectedRevision)||expectedRevision<1)
   deny('Invalid System Admin or HR attendance log request');
  const capability=await this.manualClockInCapability(boardId);
  if(capability.historicalReady!==true)
   deny('Historical attendance service is not ready');
  await checkIdentity(this.auth,this.api,access,boardId);
  const result=await this.api.rpc('timetracker_attendance_admin_create_historical',{
   p_board_id:boardId,p_employee_id:entry.employeeId,p_attendance_day:entry.date,
   p_clock_in_at:entry.clockInAt,p_clock_out_at:entry.clockOutAt,
   p_clock_out_mode:entry.clockOutMode,p_location:entry.location,
   p_work_note:entry.workNote,p_reason:entry.reason,
   p_expected_revision:expectedRevision,p_request_id:requestId
  },{retryUnauthorized:false});
  const expectedMethod=entry.clockOutMode==='standard'?
   'standard_nine_credited_hours':'admin_entered_actual';
  if(!isRecord(result)||result.mode!=='COMMITTED'||
     result.contract!=='tt-admin-historical-attendance-1'||
     result.actorId!==access.userId||result.workspaceId!==access.workspaceId||
     result.boardId!==boardId||result.employeeId!==entry.employeeId||
     !uuid.test(result.recordId||'')||!Number.isSafeInteger(Number(result.revision))||
     Number(result.revision)<=expectedRevision||!safeTime(result.clockOutAt)||
     result.clockOutMethod!==expectedMethod||typeof result.replayed!=='boolean'||
     !safeTime(result.committedAt))
   deny('Historical attendance receipt is unverified; refresh before retrying');
  await checkIdentity(this.auth,this.api,access,boardId);
  // Approved OT for that employee and date is added by the server (CP-TT-MANUAL-ENTRY-01).
  const otList=list=>Object.freeze((Array.isArray(list)?list:[]).filter(x=>isRecord(x)&&
   uuid.test(x.requestId||'')&&Number.isInteger(x.minutes)&&x.minutes>0)
   .map(x=>Object.freeze({requestId:x.requestId,minutes:x.minutes})));
  return Object.freeze({recordId:result.recordId,revision:Number(result.revision),
   clockOutAt:result.clockOutAt,clockOutMethod:result.clockOutMethod,replayed:result.replayed,
   overtimeApplied:otList(result.overtimeApplied),overtimeSkipped:otList(result.overtimeSkipped)});
 }
 rememberRejectedAttendanceRevision(boardId,expectedRevision){
  if(typeof boardId!=='string'||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)return;
  const previous=this.attendanceRevisionFloor.get(boardId);
  if(previous===undefined||expectedRevision>previous){
   this.attendanceRevisionFloor.delete(boardId);
   this.attendanceRevisionFloor.set(boardId,expectedRevision);
  }
  while(this.attendanceRevisionFloor.size>64){
   const oldest=this.attendanceRevisionFloor.keys().next().value;
   this.attendanceRevisionFloor.delete(oldest);
  }
 }
 async mutateAttendanceRecords(boardId,{action,recordIds,patch={},reason='',expectedRevision,manualClockout=false}={}){
  const rejectedRevision=this.attendanceRevisionFloor.get(boardId);
  if(Number.isSafeInteger(expectedRevision)&&expectedRevision>=1&&rejectedRevision!==undefined&&expectedRevision<=rejectedRevision)
   throw attendanceRevisionConflictError();
  const access=await this.access(boardId);
  if(!['System Admin','IT Administrator','HR'].includes(access.moduleRole))
   deny('TimeTracker administrator attendance management required');
  if(access.moduleRole==='HR'&&!manualClockout&&(
     action!=='edit'||recordIds?.length!==1||
     !isRecord(patch)||Object.keys(patch).some(k=>!['location','workNote','clockInAt','clockOutAt'].includes(k))||
     !Object.keys(patch).length))
   deny('HR may only correct one log’s location, offsite note, time-in and time-out');
  if(access.moduleRole==='IT Administrator'&&(
     action!=='edit'||recordIds?.length!==1||
     !isRecord(patch)||Object.keys(patch).some(k=>!['clockInAt','clockOutAt'].includes(k))||
     !Object.keys(patch).length))
   deny('IT Administrator may only correct one session’s recorded times');
  if(!['edit','bulk-edit','delete','bulk-delete'].includes(action)||
     !Array.isArray(recordIds)||recordIds.length<1||recordIds.length>100||
     recordIds.some(id=>!uuid.test(id))||new Set(recordIds).size!==recordIds.length||
     !Number.isSafeInteger(expectedRevision)||expectedRevision<1||
     !isRecord(patch)||typeof reason!=='string'||reason.length>500)
   deny('Attendance management request is invalid');
  await checkIdentity(this.auth,this.api,access,boardId);
  if(manualClockout&&(!TT_ATTENDANCE_MANAGER_ROLES.includes(access.moduleRole)||action!=='edit'||recordIds.length!==1||
     Object.keys(patch).length!==1||!safeTime(patch.clockOutAt)||!reason.trim()))
   deny('Manual clock-out requires a verified timestamp and reason');
  let result;
  try{
   result=manualClockout?await this.api.rpc('timetracker_attendance_admin_clock_out',{
    p_board_id:boardId,p_record_id:recordIds[0],p_clock_out_at:patch.clockOutAt,
    p_reason:reason,p_expected_revision:expectedRevision
   },{retryUnauthorized:false}):await this.api.rpc('timetracker_attendance_admin_mutate',{
    p_board_id:boardId,p_action:action,p_record_ids:recordIds,
    p_patch:patch,p_reason:reason,p_expected_revision:expectedRevision
   },{retryUnauthorized:false});
  }catch(error){
   if(error?.status===409&&error?.code==='TT_ATTENDANCE_REVISION_CONFLICT')
    this.rememberRejectedAttendanceRevision(boardId,expectedRevision);
   throw error;
  }
  if(isRecord(result)&&result.code==='TT_ATTENDANCE_REVISION_CONFLICT'){
   this.rememberRejectedAttendanceRevision(boardId,expectedRevision);
   throw attendanceRevisionConflictError(result.message);
  }
  if(!isRecord(result)||result.mode!=='COMMITTED'||
     result.contract!=='tt-attendance-admin-1'||result.actorId!==access.userId||
     result.workspaceId!==access.workspaceId||result.boardId!==boardId||
     result.action!==action||!Number.isSafeInteger(Number(result.revision))||
     Number(result.revision)<=expectedRevision||!Array.isArray(result.recordIds)||
     result.recordIds.length!==recordIds.length||recordIds.some(id=>!result.recordIds.includes(id))||
     (action.includes('delete')?Number(result.deletedCount)!==recordIds.length:
       Number(result.changedCount)!==recordIds.length))
   deny('Attendance management receipt is unverified; refresh before retrying');
  await checkIdentity(this.auth,this.api,access,boardId);
  return Object.freeze({action,recordIds:Object.freeze([...recordIds]),
   revision:Number(result.revision),changedCount:Number(result.changedCount||0),
   deletedCount:Number(result.deletedCount||0),committedAt:result.committedAt});
 }
 async submitOvertime(boardId,draft){
  if(!TT_OT_WRITES_ACCEPTED)deny('Overtime writes require signed backend acceptance');
  const before=await this.snapshot(boardId);
  if(before.access.otContractActive!==true||before.access.durationOtContractActive!==true)
   deny('Duration-only OT filing is unavailable until the signed duration workflow is active');
  const form=validatePlacedEmployeeOvertimeDraft(draft);
  if(!form.valid)deny(form.message);await checkIdentity(this.auth,this.api,before.access,boardId);
  if(form.startTime&&!before.access.exactPlacementOtContractActive&&!legacyPlacedOtMinutes(form.durationMinutes))
   deny('Exact-minute interval filing is not yet active on the server. Existing intervals require 30-minute increments up to 6 hours.');
  const receipt=await this.api.rpc(form.startTime?'timetracker_ot_submit_interval':'timetracker_ot_submit_duration',{
   p_board_id:boardId,p_date:form.date,p_reason:form.reason,
   ...(form.startTime?{p_start_time:form.startTime,p_end_time:form.endTime}:{p_duration_minutes:form.durationMinutes})
  });
  if(!isRecord(receipt)||!uuid.test(receipt.id||'')||receipt.workspaceId!==before.access.workspaceId||
   receipt.ownerId!=='cloud:'+before.access.userId||receipt.status!=='Submitted'||receipt.otPolicy!=='duration-v1'||
   receipt.durationMinutes!==form.durationMinutes||
   (form.startTime&&(Date.parse(receipt.intervalStartAt)!==form.startAt||Date.parse(receipt.intervalEndAt)!==form.endAt)))
   deny('OT submission receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:receipt.id,status:receipt.status});
 }
 async submitManualOvertime(boardId,draft){
  if(!TT_OT_WRITES_ACCEPTED)deny('Manual OT writes require signed backend acceptance');
  const before=await this.snapshot(boardId);
  if(before.access.otContractActive!==true||before.access.durationOtContractActive!==true||
     before.access.manualOtManager!==true)
   deny('System Admin / HR manual duration OT submission is unavailable (includes authorized IT filing)');
  const roster=timeTrackerOtManualRoster(before.access);
  const form=String(draft?.employeeId||'').startsWith('ojt:')?
   validateManualDurationOvertimeDraft(draft,roster):validatePlacedManualOvertimeDraft(draft,roster);
  if(!form.valid)deny(form.message);await checkIdentity(this.auth,this.api,before.access,boardId);
  if(form.employeeId.startsWith('ojt:')){
   // Interns are filed by date; the server links their log when one exists.
   const internId=form.employeeId.slice(4);
   if(!uuid.test(internId))deny('Select an active intern');
   const receipt=await this.api.rpc('timetracker_ojt_file_ot_admin',{
    p_board_id:boardId,p_intern_id:internId,p_date:form.date,
    p_minutes:form.durationMinutes,p_reason:form.reason
   });
   if(!isRecord(receipt)||receipt.internId!==internId||receipt.status!=='Submitted'||
      receipt.durationMinutes!==form.durationMinutes||receipt.submittedBy!==before.access.userId||
      typeof receipt.id!=='string'||!receipt.id.startsWith('ojt:'))
    deny('Intern OT submission receipt is not verified');
   await checkIdentity(this.auth,this.api,before.access,boardId);
   return Object.freeze({id:receipt.id,status:receipt.status,ownerId:'ojt:'+internId,
    attendanceFound:receipt.attendanceFound===true});
  }
  if(form.startTime&&!before.access.exactPlacementOtContractActive&&!legacyPlacedOtMinutes(form.durationMinutes))
   deny('Exact-minute interval filing is not yet active on the server. Existing intervals require 30-minute increments up to 6 hours.');
  const receipt=await this.api.rpc(form.startTime?'timetracker_ot_submit_manual_interval':'timetracker_ot_submit_manual_duration',{
   p_board_id:boardId,p_owner_id:form.employeeId,p_date:form.date,p_reason:form.reason,
   ...(form.startTime?{p_start_time:form.startTime,p_end_time:form.endTime}:{p_duration_minutes:form.durationMinutes})
  });
  if(!isRecord(receipt)||!uuid.test(receipt.id||'')||receipt.workspaceId!==before.access.workspaceId||
   receipt.ownerId!=='cloud:'+form.employeeId||receipt.submittedBy!==before.access.userId||receipt.submissionSource!=='manual_admin'||
   receipt.status!=='Submitted'||receipt.otPolicy!=='manual-duration-v1'||receipt.durationMinutes!==form.durationMinutes||
   (form.startTime&&(Date.parse(receipt.intervalStartAt)!==form.startAt||Date.parse(receipt.intervalEndAt)!==form.endAt)))
   deny('Manual duration OT submission receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:receipt.id,status:receipt.status,ownerId:receipt.ownerId});
 }
 async withdrawOvertime(boardId,requestId){
  if(!TT_OT_WRITES_ACCEPTED||!uuid.test(requestId||''))deny('Invalid overtime withdrawal');
  const before=await this.snapshot(boardId);
  if(before.access.otContractActive!==true||
     !before.otRequests.some(row=>row.id===requestId&&row.status==='Submitted'&&row.canWithdraw===true))
   deny('Only the creator can remove a pending OT request');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const receipt=await this.api.rpc('timetracker_ot_withdraw',{
   p_board_id:boardId,p_request_id:requestId
  });
  if(!isRecord(receipt)||receipt.id!==requestId||
     receipt.workspaceId!==before.access.workspaceId||!['Deleted','Withdrawn'].includes(receipt.status)||
     receipt.withdrawnBy!==before.access.userId)deny('Invalid signed OT withdrawal receipt');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:receipt.id,status:receipt.status});
 }
 async decideOvertime(boardId,requestId,decision){
  if(!TT_OT_WRITES_ACCEPTED)deny('Overtime decisions require signed backend acceptance');
  if(!uuid.test(requestId||'')||!['Approved','Rejected'].includes(decision))
   deny('Invalid overtime decision');
  const before=await this.snapshot(boardId);
  if(before.access.otContractActive!==true)deny('Authoritative OT contract unavailable');
  const request=before.otRequests.find(r=>r.id===requestId&&r.status==='Submitted');
  if(!request||request.canReviewOt!==true)
   deny('OT decision target is unavailable or outside the signed review scope');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const rpcName=request.otPolicy==='duration-v1'?'timetracker_ot_decide_duration':
   request.otPolicy==='manual-duration-v1'?'timetracker_ot_decide_manual_duration':
   'timetracker_ot_decide';
  const receipt=await this.api.rpc(rpcName,{
   p_board_id:boardId,p_request_id:requestId,p_decision:decision
  });
  const expectedSource=request.isManual?'manual_admin':'employee';
  if(!isRecord(receipt)||receipt.id!==requestId||
     receipt.workspaceId!==before.access.workspaceId||
     receipt.status!==decision||receipt.decidedBy!==before.access.userId||
     ((request.otPolicy==='duration-v1'||request.otPolicy==='manual-duration-v1')&&
      receipt.otPolicy!==request.otPolicy)||
     (request.isManual&&receipt.submissionSource!=='manual_admin')||
     (receipt.submissionSource!==undefined&&receipt.submissionSource!==expectedSource))
   deny('OT decision receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:requestId,status:decision});
 }
 /** Filer (while pending) or System Admin/HR (any time) edits reason and exact duration. */
 async placeOvertimeRequest(boardId,requestId,placementTime){
  if(!TT_OT_WRITES_ACCEPTED||!uuid.test(requestId||''))deny('Invalid overtime placement');
  const before=await this.snapshot(boardId);
  const request=before.otRequests.find(r=>r.id===requestId);
  if(!canPlaceHistoricalOvertime(request,before.access))deny('This request cannot currently be placed. Refresh overtime and try again.');
  const form=validateHistoricalOvertimePlacement(request,placementTime);
  if(!form.valid)deny(form.message);
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const receipt=await this.api.rpc('timetracker_ot_place_request',{
   p_board_id:boardId,p_request_id:requestId,p_expected_status:request.status,
   p_expected_duration_minutes:request.durationMinutes,p_start_time:form.startTime
  });
  if(!isRecord(receipt)||receipt.id!==requestId||receipt.workspaceId!==before.access.workspaceId||
     receipt.status!==request.status||receipt.durationMinutes!==request.durationMinutes||
     receipt.otPolicy!==request.otPolicy||receipt.placedBy!==before.access.userId||
     Date.parse(receipt.intervalStartAt)!==form.startAt||Date.parse(receipt.intervalEndAt)!==form.endAt)
   deny('Overtime placement receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:requestId,status:receipt.status,intervalStartAt:receipt.intervalStartAt,intervalEndAt:receipt.intervalEndAt});
 }
 async editOvertimeRequest(boardId,requestId,{durationMinutes,reason}={}){
  if(typeof requestId==='string'&&requestId.startsWith('ojt:'))
   return this.editInternOvertimeRequest(boardId,requestId,{durationMinutes,reason});
  if(!TT_OT_WRITES_ACCEPTED||!uuid.test(requestId||''))deny('Invalid overtime edit');
  const form=validateOvertimeRequestEdit({durationMinutes,reason});
  if(!form.valid)deny(form.message);
  const before=await this.snapshot(boardId);
  const request=before.otRequests.find(r=>r.id===requestId);
  if(before.access.otContractActive!==true||request?.canEditRequest!==true)
   deny('This overtime request can no longer be edited. Refresh overtime and try again.');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const receipt=await this.api.rpc('timetracker_ot_edit_request',{
   p_board_id:boardId,p_request_id:requestId,p_expected_status:request.status,
   p_duration_minutes:form.durationMinutes,p_reason:form.reason
  });
  if(!isRecord(receipt)||receipt.id!==requestId||receipt.workspaceId!==before.access.workspaceId||
     receipt.status!==request.status||receipt.durationMinutes!==form.durationMinutes||
     receipt.editedBy!==before.access.userId)
   deny('Overtime edit receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:requestId,status:receipt.status,durationMinutes:receipt.durationMinutes});
 }
 /** System Admin/HR removes a request at any stage; approved hours are taken off the log. */
 async deleteOvertimeRequest(boardId,requestId){
  if(typeof requestId==='string'&&requestId.startsWith('ojt:'))
   return this.deleteInternOvertimeRequest(boardId,requestId);
  if(!TT_OT_WRITES_ACCEPTED||!uuid.test(requestId||''))deny('Invalid overtime deletion');
  const before=await this.snapshot(boardId);
  const request=before.otRequests.find(r=>r.id===requestId);
  if(before.access.otContractActive!==true||request?.canDeleteRequest!==true)
   deny('This overtime request can no longer be deleted. Refresh overtime and try again.');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const receipt=await this.api.rpc('timetracker_ot_delete_request',{
   p_board_id:boardId,p_request_id:requestId,p_expected_status:request.status
  });
  if(!isRecord(receipt)||receipt.id!==requestId||receipt.workspaceId!==before.access.workspaceId||
     !['Deleted','Withdrawn'].includes(receipt.status)||receipt.previousStatus!==request.status||receipt.deletedBy!==before.access.userId)
   deny('Overtime deletion receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:requestId,previousStatus:receipt.previousStatus});
 }
 /** System Admin/HR edits an intern (OJT) request's reason and exact duration at any stage. */
 async editInternOvertimeRequest(boardId,requestId,{durationMinutes,reason}={}){
  const internRequestId=String(requestId||'').slice(4);
  if(!TT_OT_WRITES_ACCEPTED||!uuid.test(internRequestId))deny('Invalid intern overtime edit');
  const form=validateOvertimeRequestEdit({durationMinutes,reason});
  if(!form.valid)deny(form.message);
  const before=await this.snapshot(boardId);
  const request=before.otRequests.find(r=>r.id===requestId);
  if(before.access.otContractActive!==true||request?.canEditRequest!==true)
   deny('This overtime request can no longer be edited. Refresh overtime and try again.');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const receipt=await this.api.rpc('timetracker_ojt_edit_ot',{
   p_board_id:boardId,p_request_id:internRequestId,p_expected_status:request.status,
   p_minutes:form.durationMinutes,p_reason:form.reason
  });
  if(!isRecord(receipt)||receipt.id!==requestId||receipt.status!==request.status||
     receipt.durationMinutes!==form.durationMinutes||receipt.editedBy!==before.access.userId)
   deny('Intern overtime edit receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:requestId,status:receipt.status,durationMinutes:receipt.durationMinutes});
 }
 /** System Admin/HR deletes an intern (OJT) request at any stage; approved hours leave the session. */
 async deleteInternOvertimeRequest(boardId,requestId){
  const internRequestId=String(requestId||'').slice(4);
  if(!TT_OT_WRITES_ACCEPTED||!uuid.test(internRequestId))deny('Invalid intern overtime deletion');
  const before=await this.snapshot(boardId);
  const request=before.otRequests.find(r=>r.id===requestId);
  if(before.access.otContractActive!==true||request?.canDeleteRequest!==true)
   deny('This overtime request can no longer be deleted. Refresh overtime and try again.');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const receipt=await this.api.rpc('timetracker_ojt_delete_ot',{
   p_board_id:boardId,p_request_id:internRequestId,p_expected_status:request.status
  });
  if(!isRecord(receipt)||receipt.id!==requestId||receipt.status!=='Withdrawn'||
     receipt.previousStatus!==request.status||receipt.deletedBy!==before.access.userId)
   deny('Intern overtime deletion receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:requestId,previousStatus:receipt.previousStatus});
 }
 async editOvertimeDecision(boardId,requestId,expectedStatus,expectedDecidedAt,decision){
  if(!TT_OT_WRITES_ACCEPTED||!uuid.test(requestId||'')||
     !['Approved','Rejected'].includes(expectedStatus)||
     !['Approved','Rejected'].includes(decision)||decision===expectedStatus||
     typeof expectedDecidedAt!=='string'||!Number.isFinite(Date.parse(expectedDecidedAt)))
   deny('Invalid OT decision correction');
  const before=await this.snapshot(boardId);
  const request=before.otRequests.find(r=>r.id===requestId);
  if(before.access.otContractActive!==true||request?.canEditDecision!==true||
     request.status!==expectedStatus||request.decidedAt!==expectedDecidedAt)
   deny('OT decision changed or is outside the signed edit scope; refresh and try again');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  const receipt=await this.api.rpc('timetracker_ot_edit_decision',{
   p_board_id:boardId,p_request_id:requestId,p_expected_status:expectedStatus,
   p_expected_decided_at:expectedDecidedAt,p_decision:decision
  });
  if(!isRecord(receipt)||receipt.id!==requestId||
     receipt.workspaceId!==before.access.workspaceId||
     receipt.previousStatus!==expectedStatus||receipt.status!==decision||
     receipt.decidedBy!==before.access.userId||receipt.otPolicy!==request.otPolicy||
     receipt.submissionSource!==request.submissionSource)
   deny('OT decision correction receipt is not verified');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({id:requestId,status:decision});
 }
 async completeAutomaticClockOut(boardId,{recordId,geo}={}){
  if(!uuid.test(recordId||''))deny('A valid pending attendance record is required');
  const before=await this.snapshot(boardId,{clockOnly:true});
  if(before.access.attendanceWritesAccepted!==true)
   deny('Server-verified TimeTracker Clock activation required');
  const existing=before.records.find(row=>row.id===recordId);
  if(existing?.status==='Completed')
   return Object.freeze({mode:'ALREADY_CLOSED',recordId});
  if(!before.active||before.active.id!==recordId)
   deny('The pending attendance session is no longer active');
  if(before.autoClockoutUnavailable||before.autoClockout?.recordId!==recordId||
     before.autoClockout.status!=='PENDING_GPS'||
     !safeTime(before.autoClockout.scheduledClockOutAt))
   deny('The signed automatic clock-out is not pending foreground GPS');
  if(!isRecord(geo)||geo.status!=='captured'||geo.source!=='browser-geolocation'||
     !Number.isFinite(geo.latitude)||geo.latitude < -90||geo.latitude>90||
     !Number.isFinite(geo.longitude)||geo.longitude < -180||geo.longitude>180||
     !Number.isFinite(geo.accuracy)||geo.accuracy<0||geo.accuracy>100000||
     !safeTime(geo.capturedAt)||Date.now()-Date.parse(geo.capturedAt)>60000||
     Date.parse(geo.capturedAt)-Date.now()>120000)
   deny('A fresh foreground browser GPS fix is required');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  if(await this.attendanceCapability(boardId,before.access)!==true)
   deny('Signed attendance write capability changed; no action performed');
  const signal=globalThis.AbortSignal?.timeout?.(25000);
  const result=await this.api.rpc('timetracker_auto_clockout_complete',{
   p_board_id:boardId,p_record_id:recordId,p_geo:geo
  },{retryUnauthorized:false,...(signal?{signal}:{})});
  if(!isRecord(result)||result.contract!=='tt-auto-clockout-complete-1'||
     result.actorId!==before.access.userId||result.workspaceId!==before.access.workspaceId||
     result.boardId!==boardId||result.recordId!==recordId||
     !['COMMITTED','ALREADY_COMMITTED','ALREADY_CLOSED'].includes(result.mode))
   deny('Automatic clock-out completion receipt is unverified; refresh before retrying');
  if(result.mode==='ALREADY_CLOSED')return Object.freeze({mode:result.mode,recordId});
  if(!safeTime(result.scheduledClockOutAt)||
     result.scheduledClockOutAt!==before.autoClockout.scheduledClockOutAt||
     (result.mode==='COMMITTED'&&result.gpsCapturedAt!==geo.capturedAt)||
     !safeTime(result.gpsCapturedAt)||!safeTime(result.committedAt)||
     !Number.isSafeInteger(Number(result.revision))||
     (result.mode==='COMMITTED'&&Number(result.revision)<=before.revision)||
     (result.mode==='ALREADY_COMMITTED'&&Number(result.revision)<before.revision))
   deny('Automatic clock-out receipt does not match the pending schedule');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({mode:result.mode,recordId,
   scheduledClockOutAt:result.scheduledClockOutAt,
   gpsCapturedAt:result.gpsCapturedAt,revision:Number(result.revision),
   committedAt:result.committedAt});
 }
 /** CP-TT-CLOCKOUT-CONFIRM-01: the employee's own clock-out after an automatic closure.
  * Records when and where only; the recorded clock-out and credited hours never change. */
 async confirmClockOut(boardId,{recordId,geo}={}){
  const access=await this.access(boardId,{includeDirectory:false});
  if(access.userId===TIMETRACKER_SHARED_OJT_USER_ID||typeof recordId!=='string'||!recordId||recordId.length>150)
   deny('An individual attendance session is required');
  if(!isRecord(geo)||geo.status!=='captured'||geo.source!=='browser-geolocation'||
     !Number.isFinite(geo.latitude)||!Number.isFinite(geo.longitude)||!Number.isFinite(geo.accuracy))
   deny('A captured browser GPS fix is required');
  await checkIdentity(this.auth,this.api,access,boardId);
  const signal=globalThis.AbortSignal?.timeout?.(25000);
  // Safe to press again after a lost response: the server keeps the first one.
  const result=await this.api.rpc('timetracker_clockout_confirm',{
   p_board_id:boardId,p_record_id:recordId,p_geo:geo
  },{retryUnauthorized:false,...(signal?{signal}:{})});
  if(!isRecord(result)||result.contract!=='tt-clockout-confirm-1'||
     !['COMMITTED','ALREADY_CONFIRMED'].includes(result.mode)||
     result.actorId!==access.userId||result.workspaceId!==access.workspaceId||
     result.boardId!==boardId||result.recordId!==recordId||
     !safeTime(result.confirmedAt)||!safeTime(result.clockOutAt))
   deny('Clock-out receipt is unverified; refresh attendance');
  return Object.freeze({mode:result.mode,recordId,confirmedAt:result.confirmedAt,clockOutAt:result.clockOutAt});
 }
 async commit(boardId,{action,location,department,workNote='',geo,expectedRecordId=null}={}){
  if(!['clock-in','clock-out'].includes(action))deny('Unsupported attendance action');
  const before=await this.snapshot(boardId,{clockOnly:true});
  if(before.access.attendanceWritesAccepted!==true)
   deny('Server-verified TimeTracker Clock activation required');
  if(action==='clock-in'&&before.active)deny('Already clocked in');
  if(action==='clock-in'&&before.clockOutConfirm?.pending)
   deny('Clock out of your last session first');
  if(action==='clock-in'&&timeTrackerAdminRecordedToday(before.records))
   deny('HR or a System Admin already recorded your attendance for today. Ask them to correct that log instead of clocking in again.');
  if(action==='clock-out'&&!before.active)deny('No active clock-in session');
  if(action==='clock-out'&&expectedRecordId!==null&&before.active.id!==expectedRecordId)
   deny('Active attendance changed; refresh before ending the new session');
  // Clock Out inherits the signed server-recorded context, never mutable form fields.
  const committedLocation=action==='clock-out'?before.active.location:location;
  const committedDepartment=action==='clock-out'?before.active.department:
   before.access.employeeDepartment;
  if(!TT_LOCATIONS.includes(committedLocation)||!validTimeTrackerDepartmentName(committedDepartment))
   deny('A verified employee department and valid location are required');
  // The caller's department field (if supplied by an old client) is NEVER
  // authoritative. The SQL write endpoint independently enforces the mapping.
  const note=String(workNote||'').trim();
  if(note.length>500)deny('Work note exceeds 500 characters');
  // CP-TT-FIELD-LOCATION-01: Offsite (Home) needs a work plan; a field work
  // location needs the specific place. Both are carried by the same note.
  const noteRule=timeTrackerWorkNoteRule(committedLocation,before.access.email,before.access.userId);
  if(action==='clock-in'&&noteRule.required&&!note)
   deny(noteRule.kind==='field-location'?'Specific Field Works Location is mandatory':'Offsite Work Note is mandatory');
  if(!isRecord(geo)||geo.status!=='captured'||!Number.isFinite(geo.latitude)||
    geo.latitude < -90||geo.latitude>90||!Number.isFinite(geo.longitude)||
    geo.longitude < -180||geo.longitude>180||!Number.isFinite(geo.accuracy)||
    geo.accuracy<0||geo.accuracy>100000)
   deny('A captured browser GPS fix is required');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  if(await this.attendanceCapability(boardId,before.access)!==true)
   deny('Signed attendance write authorization changed; no action performed');
  // An interrupted write has an unknown outcome until a signed read reconciles it.
  // Never replay this non-idempotent RPC on an HTTP 401 or network timeout.
  const signal=globalThis.AbortSignal?.timeout?.(25000);
  const result=await this.api.rpc('timetracker_attendance_commit_v2',{
   p_board_id:boardId,p_action:action,
   p_record_id:action==='clock-out'?before.active.id:null,
   p_location:committedLocation,p_department:committedDepartment,p_geo:geo,
   p_work_note:note||null
  },{retryUnauthorized:false,...(signal?{signal}:{})});
  if(!isRecord(result)||result.mode!=='COMMITTED'||
    result.contract!=='tt-attendance-1'||
    result.actorId!==before.access.userId||
    result.workspaceId!==before.access.workspaceId||result.boardId!==boardId||
    result.action!==action||!Number.isSafeInteger(Number(result.revision))||
    Number(result.revision)<=before.revision||!safeTime(result.committedAt)||
    typeof result.recordId!=='string'||result.recordId.length<1||
    result.recordId.length>150||'value'in result||'record'in result||'geo'in result)
   deny('Attendance commit receipt is unverified; refresh before trying again');
  await checkIdentity(this.auth,this.api,before.access,boardId);
  return Object.freeze({action,revision:Number(result.revision),committedAt:result.committedAt,
   recordId:result.recordId});
 }
}
/** Obtain a genuine, recent browser-provided attendance position.
 * Give the high-accuracy provider time to lock, then retry using network
 * positioning. Browser-managed cached fixes are accepted only if fresh;
 * never invent a coordinate or reuse application-stored locations.
 * Called for explicit manual attendance actions, or when TimeTracker opens
 * with a durable automatic clock-out waiting for foreground GPS.
 */
function geolocationRequest(geolocation,options){
 return new Promise((resolve,reject)=>{
  try{geolocation.getCurrentPosition(resolve,reject,options);}
  catch(error){reject(error);}
 });
}
function locationError(reason){
 const code=Number(reason?.code);
 const denied=code===1||reason?.code==='TT_GEO_DENIED'||reason?.name==='NotAllowedError';
 const timedOut=code===3||reason?.code==='TT_GEO_TIMEOUT'||reason?.name==='TimeoutError';
 const kind=denied?'TT_GEO_DENIED':timedOut?'TT_GEO_TIMEOUT':'TT_GEO_UNAVAILABLE';
 const message=denied?'Browser location permission denied':
  timedOut?'Browser GPS acquisition timed out':'Current browser GPS fix unavailable';
 const error=new Error(message);
 error.code=kind;
 return error;
}
function capturePosition(position){
 if(gpsPositionFailureReason(position))return null;
 const {latitude,longitude,accuracy}=position.coords;
 const capturedAt=Number(position.timestamp);
 return {status:'captured',latitude,longitude,accuracy,
  capturedAt:new Date(capturedAt).toISOString(),source:'browser-geolocation'};
}
export async function captureAttendanceGeo(geolocation,{onProgress,freshOnly=false,diagnosticContext={}}={}){
 const action=diagnosticContext?.action||'unknown';
 const captureId=beginTimeTrackerGpsCapture(action);
 const startedAt=Date.now();
 const stopLifecycle=observeTimeTrackerGpsLifecycle(action,captureId);
 const stopPermission=observeTimeTrackerGpsPermission(action,captureId);
 const progress=message=>{if(typeof onProgress==='function'){
  try{onProgress(message);}catch{/* A UI update must not interrupt GPS acquisition. */}
 }};
 try{
  if(globalThis.isSecureContext===false){
   const error=new Error('Location requires a secure HTTPS connection');
   error.code='TT_GEO_INSECURE';
   recordTimeTrackerGpsDiagnostic({phase:'capture-precondition-failed',action,captureId,
    elapsedMs:Date.now()-startedAt,errorCode:error.code,reason:'insecure-context'});
   throw error;
  }
  if(!geolocation||typeof geolocation.getCurrentPosition!=='function'){
   const error=locationError({code:2});
   recordTimeTrackerGpsDiagnostic({phase:'capture-precondition-failed',action,captureId,
    elapsedMs:Date.now()-startedAt,errorCode:error.code,reason:'geolocation-api-missing'});
   throw error;
  }
  const attempts=[
   {options:{enableHighAccuracy:true,timeout:10000,maximumAge:freshOnly===true?0:25000},
    message:'Finding your GPS location…'},
   {options:{enableHighAccuracy:false,timeout:12000,maximumAge:freshOnly===true?0:45000},
    message:'GPS is taking longer; trying network-assisted location…'}
  ];
  let lastError={code:2};
  for(const [index,attempt] of attempts.entries()){
   const attemptNumber=index+1,attemptStartedAt=Date.now();
   progress(attempt.message);
   recordTimeTrackerGpsDiagnostic({phase:'attempt-start',action,captureId,
    attempt:attemptNumber,enableHighAccuracy:attempt.options.enableHighAccuracy,
    timeoutMs:attempt.options.timeout,maximumAgeMs:attempt.options.maximumAge});
   try{
    const position=await geolocationRequest(geolocation,attempt.options);
    const elapsedMs=Date.now()-attemptStartedAt;
    const reason=gpsPositionFailureReason(position);
    if(reason){
     recordTimeTrackerGpsDiagnostic({phase:'attempt-invalid-position',action,captureId,
      attempt:attemptNumber,elapsedMs,reason});
     lastError={code:2};
     continue;
    }
    const fix=capturePosition(position);
    if(fix){
     const positionAgeMs=Math.max(0,Date.now()-Number(position.timestamp));
     recordTimeTrackerGpsDiagnostic({phase:'attempt-success',action,captureId,
      attempt:attemptNumber,elapsedMs,accuracyMeters:fix.accuracy,positionAgeMs});
     recordTimeTrackerGpsDiagnostic({phase:'capture-success',action,captureId,
      elapsedMs:Date.now()-startedAt,accuracyMeters:fix.accuracy,positionAgeMs});
     return fix;
    }
    lastError={code:2};
   }catch(error){
    const code=Number(error?.code);
    const errorCode=error?.code==='TT_GEO_DENIED'?'TT_GEO_DENIED':
     error?.code==='TT_GEO_TIMEOUT'?'TT_GEO_TIMEOUT':
     error?.code==='TT_GEO_UNAVAILABLE'?'TT_GEO_UNAVAILABLE':
     code===1||error?.name==='NotAllowedError'?'TT_GEO_DENIED':
     code===3||error?.name==='TimeoutError'?'TT_GEO_TIMEOUT':'TT_GEO_UNAVAILABLE';
    recordTimeTrackerGpsDiagnostic({phase:'attempt-error',action,captureId,
     attempt:attemptNumber,elapsedMs:Date.now()-attemptStartedAt,errorCode});
    if(code===1||errorCode==='TT_GEO_DENIED'||error?.name==='NotAllowedError')
     throw locationError(error);
    lastError=error;
   }
  }
  throw locationError(lastError);
 }catch(error){
  const code=error?.code==='TT_GEO_INSECURE'?'TT_GEO_INSECURE':
   error?.code==='TT_GEO_DENIED'?'TT_GEO_DENIED':
   error?.code==='TT_GEO_TIMEOUT'?'TT_GEO_TIMEOUT':'TT_GEO_UNAVAILABLE';
  recordTimeTrackerGpsDiagnostic({phase:'capture-failed',action,captureId,
   elapsedMs:Date.now()-startedAt,errorCode:code});
  throw error;
 }finally{
  stopLifecycle();
  stopPermission();
 }
}
