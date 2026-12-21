/** Read-only historical Log projection for the authorized central TimeTracker board.
 * Only trust central signed workspace/module/board access established by native client.
 * A broad module role cannot elevate another role or reveal raw GPS/audit payloads.
 */
import {TT_LOCATIONS,creditedAttendanceRecordMs,completedLogWorkDurationMs,manilaClockMinutes} from './time-tracker-policy.js';
import {timeTrackerArrival,timeTrackerLateMinutes} from './apps/TimeTracker/time-tracker-late-policy.js';
import {TT_TEAM_OVERVIEW_ROLES} from './time-tracker-overview.js';

const isObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const isTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const deny=message=>{throw new Error(message);};
const text=(value,limit)=>String(value??'').slice(0,limit);

/** Who added a manual attendance log and why (CP-TT-MANUAL-ENTRY-01).
 * Present on logs a System Admin or HR added for an employee; null otherwise.
 * Only display fields are kept: never the adder's user id.
 */
export function timeTrackerManualEntry(record){
 const entry=isObject(record)?record.manualEntry:null;
 if(!isObject(entry))return null;
 const name=text(entry.addedByName,100).trim();
 if(!name)return null;
 const reason=typeof entry.reason==='string'?entry.reason.trim().slice(0,500):'';
 return Object.freeze({
  addedByName:name,
  addedByRole:text(entry.addedByRole,40).trim(),
  reason,
  addedAt:isTime(entry.addedAt)?entry.addedAt:null
 });
}

/** CP-TT-LOG-03: final (paid) overtime minutes added to this log by approved OT. */
export function timeTrackerLogOvertimeMinutes(record){
 const ledger=isObject(record)?record.overtimeAdjustments:null;
 if(!isObject(ledger))return 0;
 let total=0;
 for(const entry of Object.values(ledger)){
  const minutes=isObject(entry)?entry.minutes:null;
  if(Number.isInteger(minutes)&&minutes>0&&minutes<=1200)total+=minutes;
 }
 return Math.min(total,2880);
}
/** CP-TT-LOG-03: offsite note corrections by HR / System Admin, oldest first. */
export function timeTrackerNoteHistory(record){
 const history=isObject(record)&&Array.isArray(record.noteHistory)?record.noteHistory:[];
 return Object.freeze(history.slice(-20).filter(isObject).map(h=>Object.freeze({
  previous:typeof h.previous==='string'?h.previous.slice(0,500):'',
  note:typeof h.note==='string'?h.note.slice(0,500):'',
  changedByName:text(h.changedByName,100).trim()||'TimeTracker administrator',
  changedByRole:text(h.changedByRole,40).trim(),
  changedAt:isTime(h.changedAt)?h.changedAt:null
 })));
}

/** CP-TT-LOG-EDIT-01: administrative clock-in / clock-out corrections,
 * oldest first. Each entry carries what moved, who moved it and why, so a
 * corrected time is never mistaken for the employee's own clock-in. */
export function timeTrackerTimeHistory(record){
 const history=isObject(record)&&Array.isArray(record.timeHistory)?record.timeHistory:[];
 return Object.freeze(history.slice(-20).filter(isObject)
  .filter(h=>h.field==='clockIn'||h.field==='clockOut')
  .map(h=>Object.freeze({
   field:h.field,
   previous:isTime(h.previous)?h.previous:null,
   next:isTime(h.next)?h.next:null,
   reason:typeof h.reason==='string'?h.reason.slice(0,500):'',
   changedByName:text(h.changedByName,100).trim()||'TimeTracker administrator',
   changedByRole:text(h.changedByRole,40).trim(),
   changedAt:isTime(h.changedAt)?h.changedAt:null
  })));
}

/** Project all dates, not just the current day's Overview.
 * Nonmanagement users retain self-only history unless the signed shared-read contract is supplied.
 * Personnel absent from the authorized active directory are excluded, not guessed.
 */
export function projectTimeTrackerLog({value,directory=[],userId,moduleRole,sharedRead=false,latePolicy=undefined}={}){
 if(typeof userId!=='string'||!userId||!Array.isArray(directory)||
    directory.length>10000)
  deny('Signed TimeTracker Log context is invalid');
 const team=sharedRead===true||TT_TEAM_OVERVIEW_ROLES.includes(moduleRole);
 const members=new Map();
 for(const member of directory){
  if(!isObject(member)||typeof member.id!=='string'||!member.id||
     member.status!=='active'||(!team&&member.id!==userId))continue;
  members.set('cloud:'+member.id,{
   name:text(member.display_name||'Workforce member',100)
  });
 }
 if(!members.has('cloud:'+userId))
  deny('Signed TimeTracker member is absent from authorized directory');
 let state;
 try{state=typeof value==='string'?JSON.parse(value):value;}
 catch{deny('Attendance Log state is malformed');}
 if(!isObject(state)||state.version!==1||!Array.isArray(state.records)||
    state.records.length>25000)
  deny('Attendance Log schema is invalid');
 const rows=[];
 for(const record of state.records){
  if(!isObject(record)||typeof record.id!=='string'||!record.id||
     record.id.length>150||!members.has(record.ownerId)||
     !isObject(record.clockIn)||!isTime(record.clockIn.timestamp))continue;
  const inTime=record.clockIn.timestamp;
  const outTime=isObject(record.clockOut)&&isTime(record.clockOut.timestamp)?
   record.clockOut.timestamp:null;
  if(outTime&&Date.parse(outTime)<Date.parse(inTime))continue;
  const invalidOut=Boolean(record.clockOut)&&!outTime;
  const closed=record.clockOut?.status==='administratively_closed'||
    record.reconciliation?.type==='legacy_duplicate_session';
  const classification=closed?'Administrative closure':timeTrackerArrival(record.ownerId,inTime,latePolicy);
  const status=outTime?'Completed':invalidOut?'Unknown':'Active';
  const location=TT_LOCATIONS.includes(record.clockIn.location)?
   record.clockIn.location:'Unspecified';
  const clockOutMethod=outTime?
   (typeof record.clockOut.manualMethod==='string'?record.clockOut.manualMethod:
    record.clockOut.automatic===true?'automatic':
    record.clockOut.reason==='admin_manual_clock_out'?'admin_entered_actual':null):null;
  const clockOutBasis=clockOutMethod==='standard_nine_credited_hours'?
   'System-calculated standard (9 credited hours)':
   clockOutMethod==='admin_entered_actual'?
    'Admin-entered actual clock-out':
   clockOutMethod==='automatic'?
    'Automatic (9 credited hours / approved OT)':
   outTime?'Employee-recorded clock-out':'Not recorded';
  const overtimeAdded=outTime&&isObject(record.overtimeAdjustments)&&
   Object.keys(record.overtimeAdjustments).length>0;
  rows.push(Object.freeze({
   id:record.id,ownerId:record.ownerId,name:members.get(record.ownerId).name,
   clockIn:inTime,clockOut:outTime,
   department:text(record.clockIn.department||'Unassigned',80),
   location,status,classification,clockOutMethod,
   clockOutBasis:overtimeAdded?clockOutBasis+' + approved overtime':clockOutBasis,
   workNote:typeof record.clockIn.workNote==='string'?record.clockIn.workNote.slice(0,500):'',
   creditedMs:outTime?creditedAttendanceRecordMs(record,inTime,outTime):null,
   workDurationMs:outTime?completedLogWorkDurationMs(inTime,outTime,record.creditedMsOverride):null,
   manualEntry:timeTrackerManualEntry(record),
   overtimeMinutes:outTime?timeTrackerLogOvertimeMinutes(record):0,
   noteHistory:timeTrackerNoteHistory(record),
  timeHistory:timeTrackerTimeHistory(record)
  }));
 }
 rows.sort((a,b)=>Date.parse(b.clockIn)-Date.parse(a.clockIn));
 return Object.freeze({
  scope:team?'AUTHORIZED_WORKSPACE_TEAM':'OWN_ATTENDANCE_ONLY',
  rows:Object.freeze(rows)
 });
}
