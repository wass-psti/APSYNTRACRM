/** Shared TimeTracker policy primitives used by the signed client and Overview.
 * Extracted to avoid cyclical application-module initialization.
 */
export const TT_LOCATIONS=Object.freeze([
 'Office-Base Duty','Offsite (Home)','Local Field Works',
 'Out of Town Assignment','International Field Assignments'
]);
const PHT_HOUR_MS=60*60*1000;
export const TT_PHT_OFFSET_MS=8*PHT_HOUR_MS;
/** TimeTracker operational timestamps are evaluated in Philippine Time (UTC+08:00).
 * Use UTC arithmetic on a PHT-shifted timestamp, independent of browser timezone.
 */
export function manilaClockMinutes(value){
 const timestamp=new Date(value).getTime();
 if(!Number.isFinite(timestamp))return null;
 const shifted=new Date(timestamp+TT_PHT_OFFSET_MS);
 return shifted.getUTCHours()*60+shifted.getUTCMinutes();
}
/** ISO calendar day for Philippine attendance, independent of device timezone. */
export function timeTrackerManilaDay(value){
 const ms=new Date(value).getTime();
 if(!Number.isFinite(ms))return null;
 return new Date(ms+TT_PHT_OFFSET_MS).toISOString().slice(0,10);
}
export function creditedAttendanceMs(start,end){
 const a=new Date(start).getTime(),b=new Date(end).getTime();
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return 0;
 return b-a;
}

/** Use an explicit System Admin duration override when present; otherwise use elapsed time without a lunch deduction. */
export function creditedAttendanceRecordMs(record,start,end){
 const override=record?.creditedMsOverride;
 if(!record?.clockOut)return null;
 if(Number.isSafeInteger(override)&&override>=0&&override<=2678400000)
  return override;
 return creditedAttendanceMs(start,end);
}

/** Completed Log work duration is elapsed attendance time, with no lunch
 * deduction or artificial nine-hour floor. A valid signed admin
 * credit adjustment remains authoritative. The live Clock and cutoff are unchanged.
 */
export function completedLogWorkDurationMs(start,end,override){
 const a=Date.parse(start),b=Date.parse(end);
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)return null;
 if(Number.isSafeInteger(override)&&override>=0&&override<=2678400000)return override;
 return creditedAttendanceMs(start,end);
}
