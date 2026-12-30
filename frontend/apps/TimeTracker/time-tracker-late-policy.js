/** CP-TT-LATE-POLICY-01 / CP-TT-SHIFT-OT-PAY-01: per-employee late rule (mirrors the database rule).
 * standard → late after 8:00 AM; arrivals by 6/7/8 AM are paid from 6/7/8 AM (shift ends 4/5/6 PM,
 *   OT starts then); late arrivals are paid from clock-in and the shift still ends at 6 PM.
 * extended → shown as late after 10:00 AM, but nothing is deducted (9 paid hours from clock-in).
 * flexible → never late. Every employee has an explicit rule (set in TimeTracker → Employees);
 *   departments no longer imply a rule (CP-TT-TEAMS-SOURCE-04).
 * Arrival follows the employee's own rule alone. Approved overtime never turns a late
 * arrival into an on-time one.
 * Next-day grace: 9 hours or more of approved PAID OT on the previous day moves the end of
 * a standard employee's shift to the 10:00 AM basis, so overtime starts later and nothing is
 * deducted. It does not change the Arrival label. The signed snapshot's otDays lists those days.
 * The signed policy comes from timetracker_late_policy_snapshot; without it every
 * employee uses the standard 8:00 AM rule (the previous behaviour). */
import {manilaClockMinutes,timeTrackerManilaDay,creditedAttendanceMs} from './time-tracker-policy.js';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoDate=/^\d{4}-\d{2}-\d{2}$/;
export const TT_LATE_RULES=Object.freeze({
 // Shown as "Regular" (CP-TT-TEAMS-SOURCE-04); stored as 'standard'.
 standard:Object.freeze({label:'Regular',detail:'Late after 8:00 AM',cutoffMinutes:480}),
 extended:Object.freeze({label:'Extended',detail:'Late after 10:00 AM (no deduction)',cutoffMinutes:600}),
 flexible:Object.freeze({label:'Flexible',detail:'Never late',cutoffMinutes:null})
});
export const TT_SHIFT_END_MINUTES=1080;
const rules=new Set(Object.keys(TT_LATE_RULES));

/** Validate the signed snapshot; returns null for anything outside the signed scope. */
export function projectShiftChanges(rows=[]){
 const changes=new Map();
 // Keep timestamps with this signed snapshot across the React bundle boundary.
 const changeSetAt=new Map();
 Object.defineProperty(changes,'setAtByDay',{value:changeSetAt});
 if(!Array.isArray(rows))return changes;
 for(const row of rows){
  if(!uuid.test(row?.userId||'')||typeof row.expectedAt!=='string')continue;
  const day=timeTrackerManilaDay(row.expectedAt);
  if(!day)continue;
  changes.set(row.userId+'|'+day,row.expectedAt);
  if(typeof row.setAt==='string'&&Number.isFinite(Date.parse(row.setAt)))changeSetAt.set(row.userId+'|'+day,row.setAt);
 }
 return changes;
}
/** CP-TT-CHANGE-SHIFT-02: {expectedAt,setAt} when this clock-in used a changed shift, else null. */
export function shiftChangeInfo(ownerId,clockIn,policy=current){
 const expectedAt=expectedShift(ownerId,clockIn,policy);
 if(!expectedAt)return null;
 return {expectedAt,setAt:policy.shiftChanges.setAtByDay?.get(memberId(ownerId)+'|'+timeTrackerManilaDay(clockIn))||null};
}
export function expectedShift(ownerId,clockIn,policy=current){
 return policy?.shiftChanges?.get(memberId(ownerId)+'|'+timeTrackerManilaDay(clockIn))||null;
}
export function projectTimeTrackerLatePolicy(raw,{userId,workspaceId,boardId}={}){
 if(raw?.contract!=='tt-late-policy-1'||raw.actorId!==userId||raw.workspaceId!==workspaceId||
  raw.boardId!==boardId||!Array.isArray(raw.employees)||!Array.isArray(raw.otDays)||
  raw.employees.length>10000||raw.otDays.length>200000)return null;
 const byUser=new Map();
 for(const e of raw.employees){
  if(!uuid.test(e?.userId||'')||byUser.has(e.userId)||!rules.has(e.rule)||
   (e.override!==null&&!rules.has(e.override)))return null;
  byUser.set(e.userId,Object.freeze({rule:e.rule,override:e.override,
   department:typeof e.department==='string'?e.department:null}));
 }
 const otDays=new Set();
 for(const d of raw.otDays){
  if(!uuid.test(d?.userId||'')||!isoDate.test(d.date||''))return null;
  otDays.add(d.userId+'|'+d.date);
 }
 return Object.freeze({scope:'SIGNED_TIMETRACKER_LATE_POLICY',userId,workspaceId,boardId,
  canManage:raw.canManage===true,byUser,otDays,shiftChanges:projectShiftChanges(raw.shiftChanges)});
}

let current=null;
/** The verified policy used by Log, Overview, Reports and My Hours labels. */
export function setTimeTrackerLatePolicy(policy){current=policy?.scope==='SIGNED_TIMETRACKER_LATE_POLICY'?policy:null;}
export function getTimeTrackerLatePolicy(){return current;}

const memberId=ownerId=>String(ownerId||'').replace(/^cloud:/,'');
const previousDay=day=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);};
export function timeTrackerLateRule(ownerId,policy=current){
 return policy?.byUser.get(memberId(ownerId))?.rule||'standard';
}
/** Late time in minutes after midnight PHT, or null when the employee is flexible. */
/** CP-TT-LOG-05: the late time by rule alone — standard 8:00 AM, extended 10:00 AM,
 * flexible never. Overtime is deliberately not consulted: an employee who files overtime
 * still follows their own late protocol. */
export function timeTrackerArrivalCutoffMinutes(ownerId,policy=current){
 return TT_LATE_RULES[timeTrackerLateRule(ownerId,policy)].cutoffMinutes;
}
/** The late time the shift end is measured from (mirrors private.tt_late_cutoff_minutes):
 * the same rule, except that 9 hours or more of approved paid OT the day before moves a
 * standard employee to the 10:00 AM basis. Used for when overtime starts, never for Arrival. */
export function timeTrackerLateCutoffMinutes(ownerId,clockIn,policy=current){
 const rule=timeTrackerLateRule(ownerId,policy);
 if(rule==='flexible')return null;
 if(rule==='extended')return 600;
 const day=timeTrackerManilaDay(clockIn);
 if(day&&policy?.otDays.has(memberId(ownerId)+'|'+previousDay(day)))return 600;
 return 480;
}
/** 'Late' | 'On time' | 'Flexible' | 'Unknown' for one clock-in. */
export function timeTrackerArrival(ownerId,clockIn,policy=current){
 const minutes=manilaClockMinutes(clockIn);
 if(minutes===null)return 'Unknown';
 const expected=expectedShift(ownerId,clockIn,policy);
 const cutoff=expected?manilaClockMinutes(expected):timeTrackerArrivalCutoffMinutes(ownerId,policy);
 if(cutoff===null)return 'Flexible';
 return minutes>cutoff?'Late':'On time';
}
export function timeTrackerLateMinutes(ownerId,clockIn,policy=current){
 const minutes=manilaClockMinutes(clockIn);
 const expected=expectedShift(ownerId,clockIn,policy);
 const cutoff=expected?manilaClockMinutes(expected):timeTrackerArrivalCutoffMinutes(ownerId,policy);
 return minutes===null||cutoff===null?0:Math.max(0,minutes-cutoff);
}
/** Short text for the Employees page, e.g. "Late after 10:00 AM · Sales and Marketing default". */
export function timeTrackerLateRuleText(userId,policy=current){
 const entry=policy?.byUser.get(userId);
 if(!entry)return '';
 return TT_LATE_RULES[entry.rule].detail+(entry.override?' · set for this employee':' · '+(entry.rule==='extended'?'department default':'default'));
}

/** CP-TT-LOG-03: when the regular shift ends and overtime starts for one clock-in
 * (mirrors private.tt_late_aware_threshold). Returns epoch ms, or null.
 * - Nine credited hours from clock-in (lunch 12–1 PM unpaid) for Extended and
 *   Flexible employees and for standard arrivals outside the late window.
 * - Standard, at or before 8:00 AM: paid from 6/7/8 AM, shift ends ten hours later.
 * - Standard and late: the shift still ends ten hours after the late time (6 PM, or
 *   8 PM with next-day grace), or at nine credited hours if that is earlier. */
export function timeTrackerNineCreditedHoursEnd(clockIn){
 const start=Date.parse(clockIn);
 if(!Number.isFinite(start))return null;
 const target=9*3600000;
 let end=start+target;
 for(let i=0;i<4;i++){
  const short=target-creditedAttendanceMs(start,end);
  if(short<=0)break;
  end+=short;
 }
 return end;
}
export function timeTrackerOtStartAt(ownerId,clockIn,policy=current){
 // CP-TT-CHANGE-SHIFT-02: a changed shift always spans 10 hours (9 paid + 1-hour break).
 if(expectedShift(ownerId,clockIn,policy))
  return timeTrackerShiftCreditStart(ownerId,clockIn,policy)+10*3600000;
 const nine=timeTrackerNineCreditedHoursEnd(clockIn);
 if(nine===null)return null;
 if(timeTrackerLateRule(ownerId,policy)!=='standard')return nine;
 const minute=manilaClockMinutes(clockIn);
 const dayStart=Date.parse(timeTrackerManilaDay(clockIn)+'T00:00:00+08:00');
 if(minute<=480){
  const start=minute<=360?360:minute<=420?420:480;
  return dayStart+(start+600)*60000;
 }
 const cutoff=timeTrackerLateCutoffMinutes(ownerId,clockIn,policy);
 if(minute<=cutoff||minute>=cutoff+600)return nine;
 return Math.min(nine,dayStart+(cutoff+600)*60000);
}
/** CP-TT-LOG-04: when the paid 9-hour shift starts for one clock-in
 * (mirrors private.tt_shift_credit_start). Returns epoch ms, or null.
 * Standard employees arriving at or before 8:00 AM are paid from 6, 7 or 8 AM,
 * so an arrival at 5:51 AM is paid from 6:00 AM. Everyone else — late standard
 * arrivals, Extended and Flexible — is paid from their own clock-in. */
export function timeTrackerShiftCreditStart(ownerId,clockIn,policy=current){
 const start=Date.parse(clockIn);
 if(!Number.isFinite(start))return null;
 const expected=expectedShift(ownerId,clockIn,policy);
 if(expected)return Math.max(start,Date.parse(expected));
 if(timeTrackerLateRule(ownerId,policy)!=='standard')return start;
 const minute=manilaClockMinutes(clockIn);
 if(minute>480)return start;
 const dayStart=Date.parse(timeTrackerManilaDay(clockIn)+'T00:00:00+08:00');
 return dayStart+(minute<=360?360:minute<=420?420:480)*60000;
}
