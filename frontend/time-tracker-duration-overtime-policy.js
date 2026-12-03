/**
 * Pure duration-OT policy. No database writes or client-side authorization.
 * Integration must run equivalent rules against locked authoritative server rows.
 * Legacy range-based OT and historical manual OT must not enter this policy.
 */
import {creditedAttendanceMs} from './time-tracker-policy.js';
export const TT_REGULAR_WORK_MINUTES=540;
export const TT_OT_MIN_MINUTES=30;
export const TT_OT_MAX_MINUTES=360;
const minuteMs=60_000;
function extendedCutoff(base,minutes){
 const target=minutes*minuteMs;
 let lo=0,hi=48*60*minuteMs;
 if(creditedAttendanceMs(base,base+hi)<target)throw new RangeError('OT target outside supported window');
 while(lo<hi){
  const mid=lo+Math.floor((hi-lo)/2);
  if(creditedAttendanceMs(base,base+mid)>=target)hi=mid;else lo=mid+1;
 }
 return base+lo;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId=value=>typeof value==='string'&&uuid.test(value);
const instant=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return null;
 const ms=Date.parse(value);
 return Number.isFinite(ms)?ms:null;
};
const workDate=value=>{
 if(instant(value)===null)return null;
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));
 const part=type=>parts.find(p=>p.type===type)?.value;
 return [part('year'),part('month'),part('day')].join('-');
};
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export function validDurationOvertimeMinutes(value){
 return Number.isInteger(value)&&value>=TT_OT_MIN_MINUTES&&value<=TT_OT_MAX_MINUTES;
}
/**
 * Normalized input: explicit workspaceId, employeeId, recordId; ISO timestamps.
 * regularCutoffAt is the existing authoritative lunch-adjusted nine-hour cutoff.
 * All attendance records for the owner/work date, including completed rows, are
 * needed for unbound requests; a partial UI snapshot is not sufficient.
 * Requests must explicitly use policy 'duration-v1', source 'employee'.
 */
export function resolveDurationOvertime({workspaceId,employeeId,recordId,clockInAt,
 regularCutoffAt,records=[],requests=[]}={}){
 const start=instant(clockInAt),base=instant(regularCutoffAt);
 if(!isId(workspaceId)||!isId(employeeId)||!isId(recordId)||start===null||
  base===null||base<start+TT_REGULAR_WORK_MINUTES*minuteMs||
  !Array.isArray(records)||!Array.isArray(requests))throw new TypeError('Invalid authoritative attendance context');
 const date=workDate(clockInAt);
 const fallback=reason=>({reason,attendanceRecordId:recordId,workDate:date,requestId:null,
  approvedMinutes:0,targetMinutes:TT_REGULAR_WORK_MINUTES,cutoffAt:new Date(base).toISOString()});
 const scope=r=>r?.workspaceId===workspaceId&&r?.employeeId===employeeId;
 const matches=records.filter(r=>scope(r)&&workDate(r.clockInAt)===date);
 const current=matches.filter(r=>r.recordId===recordId);
 if(current.length!==1||instant(current[0].clockInAt)!==start)return fallback('record-mismatch');
 if(current[0].clockOutAt!==null)return fallback('record-not-active');
 const nextDate=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const hasPlacement=r=>r.intervalStartAt!=null||r.intervalEndAt!=null;
 const eligible=requests.filter(r=>scope(r)&&(r.workDate===date||(hasPlacement(r)&&r.workDate===nextDate))&&
  r.status==='Approved'&&r.policy==='duration-v1'&&r.source==='employee');
 if(eligible.length===0)return fallback('no-approved-duration-ot');
 if(eligible.filter(r=>!hasPlacement(r)).length>1)return fallback('ambiguous-requests');
 const intervals=[];
 let deniedReason='invalid-request';
 for(const request of eligible){
  if(!isId(request.requestId)||!validDate(request.workDate)||!validDurationOvertimeMinutes(request.durationMinutes))continue;
  if(request.attendanceRecordId!=null&&request.attendanceRecordId!==recordId){deniedReason='bound-to-other-record';continue;}
  if(request.attendanceClockInAt!=null&&instant(request.attendanceClockInAt)!==start){deniedReason='bound-to-other-record';continue;}
  if(request.attendanceRecordId==null&&(matches.length!==1||(request.workDate!==date&&
    records.some(r=>scope(r)&&workDate(r.clockInAt)===request.workDate)))){deniedReason='ambiguous-attendance';continue;}
  const approvedAt=instant(request.approvedAt),submittedAt=instant(request.submittedAt);
  if(approvedAt===null||submittedAt===null||submittedAt>approvedAt||approvedAt>=base){deniedReason='approval-not-before-cutoff';continue;}
  const placed=hasPlacement(request);
  const from=placed?instant(request.intervalStartAt):base;
  const to=placed?instant(request.intervalEndAt):extendedCutoff(base,request.durationMinutes);
  if(from===null||to===null||to<=from||(placed&&(workDate(request.intervalStartAt)!==request.workDate||
   to-from!==request.durationMinutes*minuteMs||request.durationMinutes%30!==0)))continue;
  intervals.push({id:request.requestId,from,to});
 }
 if(intervals.length===0)return fallback(deniedReason);
 const limit=extendedCutoff(base,TT_OT_MAX_MINUTES),used=[];
 let cursor=base;
 intervals.sort((a,b)=>a.from-b.from||a.id.localeCompare(b.id));
 for(const interval of intervals){
  const end=Math.min(interval.to,limit);
  if(end<=cursor||interval.from>=limit)continue;
  if(interval.from>cursor&&creditedAttendanceMs(cursor,interval.from)>0)continue;
  cursor=end;used.push(interval.id);
  if(cursor>=limit)break;
 }
 if(used.length===0)return fallback('no-continuous-approved-duration-ot');
 const approvedMinutes=Math.floor(creditedAttendanceMs(base,cursor)/minuteMs);
 return {reason:'approved-duration-ot',attendanceRecordId:recordId,workDate:date,
  requestId:used.length===1?used[0]:null,requestIds:used,approvedMinutes,
  targetMinutes:TT_REGULAR_WORK_MINUTES+approvedMinutes,cutoffAt:new Date(cursor).toISOString()};
}
/** Credited minutes must already exclude unpaid breaks. Approval is a cap,
 * not proof of worked hours. Only use an independently verified association.
 */
export function computeDurationOvertimeCredit(creditedMinutes,approvedMinutes){
 if(!Number.isSafeInteger(creditedMinutes)||creditedMinutes<0||
  !(approvedMinutes===0||validDurationOvertimeMinutes(approvedMinutes)))
  throw new TypeError('Invalid credited or approved minutes');
 const regularMinutes=Math.min(creditedMinutes,TT_REGULAR_WORK_MINUTES);
 const actualOvertimeMinutes=Math.max(0,creditedMinutes-TT_REGULAR_WORK_MINUTES);
 const payableOvertimeMinutes=Math.min(approvedMinutes,actualOvertimeMinutes);
 return {regularMinutes,actualOvertimeMinutes,payableOvertimeMinutes,
  excessUnapprovedMinutes:actualOvertimeMinutes-payableOvertimeMinutes,
  totalPayableMinutes:regularMinutes+payableOvertimeMinutes};
}
