/** CP-TT-CLOCKOUT-CONFIRM-01. The shift closes by itself; the employee must still clock out.
 * The server decides who owes a clock-out. This module validates and words it.
 * A missing or invalid read means "feature off": it never blocks attendance.
 */
import {manilaDay} from '../../time-tracker-overview.js';
import {formatTimeTrackerHoursMinutes} from '../../time-tracker-duration-format.js';
import {formatTimeTrackerClock,formatTimeTrackerShortDateTime} from '../../time-tracker-time-format.js';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const recordId=v=>typeof v==='string'&&v.length>0&&v.length<=150;

/** The signed employee's own outstanding clock-out: {enabled,pending}. */
export function projectOwnClockOutConfirm(value){
 const off=Object.freeze({enabled:false,pending:null});
 if(value?.enabled!==true)return off;
 const p=value.pending;
 if(p===null||p===undefined)return Object.freeze({enabled:true,pending:null});
 if(!recordId(p.recordId)||!time(p.clockInAt)||!time(p.clockOutAt))return off;
 return Object.freeze({enabled:true,pending:Object.freeze({
  recordId:p.recordId,clockInAt:p.clockInAt,clockOutAt:p.clockOutAt})});
}
/** Workspace Log read, keyed by record id; null when it does not match the signed scope. */
export function projectClockOutConfirmSnapshot(raw,{userId,workspaceId,boardId}={}){
 if(raw?.contract!=='tt-clockout-confirm-snapshot-1'||raw.actorId!==userId||
  raw.workspaceId!==workspaceId||raw.boardId!==boardId||!Array.isArray(raw.rows)||raw.rows.length>25000)return null;
 const byRecord=new Map();
 for(const r of raw.rows){
  if(!recordId(r?.recordId)||!uuid.test(r.employeeId||'')||typeof r.required!=='boolean'||
   (r.confirmedAt!==null&&!time(r.confirmedAt)))return null;
  byRecord.set(r.recordId,Object.freeze({ownerId:'cloud:'+r.employeeId,confirmedAt:r.confirmedAt,required:r.required}));
 }
 return Object.freeze({own:projectOwnClockOutConfirm(raw.own),byRecord});
}
/** Attach the evidence to already-authorized Log rows. */
export function withClockOutConfirm(rows,snapshot){
 if(!snapshot||!Array.isArray(rows))return rows;
 return Object.freeze(rows.map(row=>{
  const c=snapshot.byRecord.get(row?.id);
  return c&&c.ownerId===row.ownerId?
   Object.freeze({...row,clockOutConfirm:Object.freeze({confirmedAt:c.confirmedAt,required:c.required})}):row;
 }));
}
/** Wording shared by the Log row, the details popup, Activity and CSV. Null when nothing applies. */
export function clockOutConfirmView(row){
 const c=row?.clockOutConfirm;
 if(!c||!time(row.clockOut))return null;
 if(!c.confirmedAt)return c.required?Object.freeze({confirmed:false,tone:'amber',badge:'No clock-out yet',
  value:'Not yet clocked out by the employee',
  note:'The shift was closed automatically. The employee still has to clock out.'}):null;
 const gap=Date.parse(c.confirmedAt)-Date.parse(row.clockOut);
 const laterDay=manilaDay(c.confirmedAt)>manilaDay(row.clockOut);
 const minutes=Math.floor(Math.abs(gap)/60000);
 const distance=minutes<1?'At the recorded clock-out':
  formatTimeTrackerHoursMinutes(minutes)+(gap>0?' after':' before')+' the recorded clock-out';
 return Object.freeze({confirmed:true,laterDay,tone:laterDay?'amber':'green',
  badge:minutes<1?'':'Actual '+(laterDay?formatTimeTrackerShortDateTime(c.confirmedAt).split(',')[0]:formatTimeTrackerClock(c.confirmedAt)),
  value:formatTimeTrackerShortDateTime(c.confirmedAt),
  note:distance+(gap>0&&minutes>=1?'. Not added to hours':'')+
   (laterDay?'. Done on a later day, so the location may not be where the shift ended.':'.')});
}
/** Clock screen text for an outstanding clock-out. */
export function clockOutConfirmPrompt(pending,now=new Date()){
 if(!pending)return null;
 const out=formatTimeTrackerClock(pending.clockOutAt);
 const today=manilaDay(pending.clockOutAt)===manilaDay(now);
 return Object.freeze({title:'You still need to clock out',
  description:'Your '+(today?'shift':formatTimeTrackerShortDateTime(pending.clockInAt)+' shift')+
   ' was closed automatically at '+(today?out:formatTimeTrackerShortDateTime(pending.clockOutAt))+
   '. Clock out now to record your actual time and location.',
  hint:'Time after '+out+' is not added to your hours. You can start a new session after this.'});
}
