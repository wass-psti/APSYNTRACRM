import {memberAvatarContent} from './member-avatars.js';
import {formatTimeTrackerClock,formatTimeTrackerDateTime,formatTimeTrackerWallClock,parseTimeTrackerClockInput} from './time-tracker-time-format.js';
/** OT records use the signed PostgreSQL workflow and existing request table. */
export const TT_OT_WRITES_ACCEPTED=true;
export const TT_OT_MAX_WEEK_OFFSET=5200;
export const TT_OT_DEFAULT_FILTERS=Object.freeze({weekOffset:0,from:'',to:'',status:'Today',search:'',sort:'newest'});
/** Status tabs: requests filed today (default), then the period-based views. */
export const TT_OT_STATUS_FILTERS=Object.freeze(['Today','All','Submitted','Approved','Rejected']);
/** Date and time a request was filed or decided, as in Leave Manager (Philippine Time). */
export function timeTrackerOtWhen(value){
 const t=value?new Date(value):null;
 return t&&Number.isFinite(+t)?t.toLocaleString('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'';
}
/** Longest custom date range the OT view accepts (about 10 years), matching the week-navigation history limit. */
export const TT_OT_MAX_RANGE_DAYS=3660;
/** Exact overtime: any whole number of minutes from 1 minute to 20 hours. */
export const TT_OT_MIN_REQUEST_MINUTES=1;
export const TT_OT_MAX_REQUEST_MINUTES=1200;
export const TT_OT_MAX_REQUEST_HOURS=TT_OT_MAX_REQUEST_MINUTES/60;
/** CP-TT-SHIFT-OT-PAY-01 (mirrors private.tt_ot_paid_minutes): requests of 4 hours or more
 * include a 30-minute unpaid break. The paid duration is what is added to the attendance log. */
export const TT_OT_BREAK_THRESHOLD_MINUTES=240;
export const TT_OT_BREAK_MINUTES=30;
export const TT_OT_PAID_POLICY='Requests of 4 hours or more include a 30-minute unpaid break: 4 hr requested = 3 hr 30 min paid overtime.';
export function timeTrackerOtPaidMinutes(requested){
 if(!Number.isInteger(requested)||requested<1)return null;
 return requested>=TT_OT_BREAK_THRESHOLD_MINUTES?requested-TT_OT_BREAK_MINUTES:requested;
}
/** One line for the filing forms: what the log will receive for the requested minutes. */
export function timeTrackerOtPaidText(requested){
 const paid=timeTrackerOtPaidMinutes(requested);
 if(paid===null)return TT_OT_PAID_POLICY;
 return 'Paid overtime added to the log: '+timeTrackerOtDurationLabel(paid)+
  (paid<requested?' (30-minute break deducted for 4 hours or more).':' (no break deduction under 4 hours).');
}
const paidLine=minutes=>'<p class="tt-ot-paid" data-tt-ot-paid aria-live="polite">'+esc(timeTrackerOtPaidText(minutes))+'</p>';
export const TT_OT_DURATION_MESSAGE='Enter 1 minute to '+TT_OT_MAX_REQUEST_HOURS+' hours (hours and minutes).';
export const validTimeTrackerOtMinutes=m=>Number.isInteger(m)&&m>=TT_OT_MIN_REQUEST_MINUTES&&m<=TT_OT_MAX_REQUEST_MINUTES;
/** Read a Hours + Minutes pair (ids '<prefix>-hours' and '<prefix>-minutes'). */
export function timeTrackerOtFormMinutes(scope,prefix){
 const h=String(scope?.querySelector?.('#'+prefix+'-hours')?.value??'').trim();
 const m=String(scope?.querySelector?.('#'+prefix+'-minutes')?.value??'').trim();
 if(h===''&&m==='')return null;
 const hours=h===''?0:Number(h),minutes=m===''?0:Number(m);
 if(!Number.isInteger(hours)||!Number.isInteger(minutes)||hours<0||minutes<0||minutes>59)return null;
 const total=hours*60+minutes;
 return validTimeTrackerOtMinutes(total)?total:null;
}
/** Signed workflow, not clock state, determines filing readiness. */
export function timeTrackerOtFilingAvailability(access={},busy=false,manual=false){
 if(access.ojtReadOnly===true)return {canOpen:false,canSubmit:false,reason:'Intern overtime filing requires an intern-specific signed workflow.'};
 const permitted=!manual||access.manualOtManager===true;
 const ready=TT_OT_WRITES_ACCEPTED&&access.otContractActive===true&&
  access.durationOtContractActive===true;
 const reason=busy?'TimeTracker is finishing another operation. Try again when it completes.':
  !permitted?'Manual OT filing is unavailable for this TimeTracker session.':
  !ready?'Duration-only OT filing is not active for this workspace yet. Refresh overtime to check the workflow again.':'';
 return {canOpen:permitted&&!busy,canSubmit:permitted&&ready&&!busy,reason};
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const msDay=86400000;
const validDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
 Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const phtDate=at=>{
 const d=new Date(new Date(at).getTime()+8*3600000);
 return {day:d.toISOString().slice(0,10),minutes:d.getUTCHours()*60+d.getUTCMinutes()};
};
const phtDay=(at=new Date())=>phtDate(at).day;
const fmt=x=>validDay(x)?new Intl.DateTimeFormat('en-US',{
 timeZone:'UTC',month:'short',day:'numeric',year:'numeric'
}).format(new Date(x+'T00:00:00Z')):'—';
const minutesLabel=minutes=>Number.isInteger(minutes)&&minutes>=0?
 (Math.floor(minutes/60)?Math.floor(minutes/60)+'h':'')+
 (minutes%60?' '+minutes%60+'m':minutes===0?'0h':''):'—';
/** Advisory only: use the signed snapshot, never infer actual time overlap or payable credit. */
export function timeTrackerOtExistingSummary(requests,ownerId,date){
 if(!Array.isArray(requests)||!ownerId||!validDay(date))return '';
 const active=requests.filter(r=>r&&r.ownerId===ownerId&&r.date===date&&
  (r.status==='Submitted'||r.status==='Approved'));
 if(!active.length)return '';
 const describe=(status,label)=>{
  const matches=active.filter(r=>r.status===status);
  const known=matches.filter(r=>validTimeTrackerOtMinutes(r.durationMinutes));
  const total=known.reduce((sum,r)=>sum+r.durationMinutes,0);
  return label+': '+matches.length+' request(s), '+minutesLabel(total).trim()+
   (known.length!==matches.length?' plus unavailable durations':'');
 };
 return 'Existing overtime in loaded records. '+describe('Approved','Approved')+
  '; '+describe('Submitted','Pending')+
  '. Review existing entries before submitting additional overtime or correcting a request. '+
  'These totals do not establish non-overlap or attendance credit.';
}
function existingOtNotice(requests,ownerId,date){
 const summary=timeTrackerOtExistingSummary(requests,ownerId,date);
 return '<p class="tt-ot-gate" data-tt-ot-existing-summary role="status"'+
  (summary?'':' hidden')+'>'+esc(summary)+'</p>';
}
function syncExistingOtNotice(form,requests,ownerId,date){
 const notice=form.querySelector('[data-tt-ot-existing-summary]');
 if(!notice||!Array.isArray(requests))return;
 const summary=timeTrackerOtExistingSummary(requests,ownerId,date);
 notice.textContent=summary;
 notice.hidden=!summary;
}
function manualOtOwnerId(employeeId){
 return employeeId?(employeeId.startsWith('ojt:')?employeeId:'cloud:'+employeeId):'';
}

export function timeTrackerOtWeek(offset=0,at=new Date()){
 if(!Number.isInteger(offset)||Math.abs(offset)>TT_OT_MAX_WEEK_OFFSET)throw Error('Invalid OT week');
 const today=phtDay(at);
 const startMs=Date.parse(today+'T00:00:00Z')-
  new Date(today+'T00:00:00Z').getUTCDay()*msDay+offset*7*msDay;
 const iso=ms=>new Date(ms).toISOString().slice(0,10);
 const start=iso(startMs),end=iso(startMs+6*msDay);
 return {start,end,today,label:fmt(start)+' – '+fmt(end),
  days:Array.from({length:7},(_,i)=>iso(startMs+i*msDay))};
}
export function timeTrackerOtWeekOffsetForDate(date,at=new Date()){
 if(!validDay(date))throw Error('Select a valid OT date');
 const target=Date.parse(date+'T00:00:00Z');
 const targetStart=target-new Date(target).getUTCDay()*msDay;
 const currentStart=Date.parse(timeTrackerOtWeek(0,at).start+'T00:00:00Z');
 const offset=(targetStart-currentStart)/(7*msDay);
 if(!Number.isInteger(offset)||Math.abs(offset)>TT_OT_MAX_WEEK_OFFSET)
  throw Error('OT date is outside the supported history range');
 return offset;
}
/** Validate a custom From/To filter. One empty side means a single day; both empty clears the range. */
export function validateTimeTrackerOtRange({from='',to=''}={}){
 const start=String(from??'').trim(),end=String(to??'').trim();
 if(!start&&!end)return {valid:true,from:'',to:''};
 const a=start||end,b=end||start;
 if(!validDay(a)||!validDay(b))return {valid:false,message:'Select valid From and To dates.'};
 if(a>b)return {valid:false,message:'The From date must be on or before the To date.'};
 if((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/msDay>TT_OT_MAX_RANGE_DAYS)
  return {valid:false,message:'Choose a date range of 10 years or less.'};
 return {valid:true,from:a,to:b};
}
/** The period the OT table shows: the custom date range when one is set, otherwise the selected week. */
export function timeTrackerOtPeriod(filters={},at=new Date()){
 const opts={...TT_OT_DEFAULT_FILTERS,...filters};
 const range=validateTimeTrackerOtRange(opts);
 if(range.valid&&range.from)return {start:range.from,end:range.to,custom:true,
  label:range.from===range.to?fmt(range.from):fmt(range.from)+' – '+fmt(range.to)};
 const week=timeTrackerOtWeek(opts.weekOffset,at);
 return {start:week.start,end:week.end,custom:false,label:week.label};
}
export function overtimeDurationMinutes(start,end){
 if(!/^\d{2}:\d{2}$/.test(start||'')||!/^\d{2}:\d{2}$/.test(end||''))return null;
 const [h,m]=start.split(':').map(Number),[eh,em]=end.split(':').map(Number);
 if(h>23||eh>23||m>59||em>59)return null;
 let result=eh*60+em-h*60-m;if(result<=0)result+=1440;
 return result>=30&&result<=360?result:null;
}
function validateReason(reason){
 const description=String(reason||'').trim();
 if(description.length<10||description.length>500)
  return {valid:false,message:'Reason must be 10–500 characters.'};
 return {valid:true,reason:description};
}
export function validateDurationOvertimeDraft({date,durationMinutes,reason}={},at=new Date()){
 if(!validDay(date))return {valid:false,message:'Select a valid work date.'};
 const gap=(Date.parse(date+'T00:00:00Z')-Date.parse(phtDay(at)+'T00:00:00Z'))/msDay;
 // No time-of-day cutoff: OT may be filed before, during or after the shift.
 if(gap<-30||gap>7)return {valid:false,message:'Choose a date within the past 30 days or the next 7 days.'};
 if(!validTimeTrackerOtMinutes(durationMinutes))
  return {valid:false,message:TT_OT_DURATION_MESSAGE};
 const reasonResult=validateReason(reason);if(!reasonResult.valid)return reasonResult;
 return {valid:true,date,durationMinutes,reason:reasonResult.reason};
}
export function validateOvertimeDraft({date,start,end,reason}={},at=new Date()){
 if(!validDay(date))return {valid:false,message:'Select a valid date.'};
 const gap=(Date.parse(date+'T00:00:00Z')-
  Date.parse(phtDay(at)+'T00:00:00Z'))/msDay;
 if(gap < -30||gap > 7)return {valid:false,message:'Choose a day within the last 30 or next 7 days.'};
 const durationMinutes=overtimeDurationMinutes(start,end);
 if(durationMinutes===null)return {valid:false,message:'Use same-day times for 30 minutes to 6 hours.'};
 const reasonResult=validateReason(reason);
 if(!reasonResult.valid)return reasonResult;
 return {valid:true,date,start,end,reason:reasonResult.reason,durationMinutes};
}
/** Manual OT must be for an active directory employee and elapsed work only. */
export function validateManualOvertimeDraft({
 employeeId,date,start,end,reason
}={},directory=[],at=new Date()){
 if(typeof employeeId!=='string'||!directory.some(user=>
  user&&user.id===employeeId&&user.status==='active'))
  return {valid:false,message:'Select an active TimeTracker employee.'};
 if(!validDay(date))return {valid:false,message:'Select a valid overtime date.'};
 const now=phtDate(at);
 if(date>now.day)return {valid:false,message:'Manual OT cannot be entered for a future date.'};
 const durationMinutes=overtimeDurationMinutes(start,end);
 if(durationMinutes===null)return {valid:false,message:'Use same-day times for 30 minutes to 6 hours.'};
 const endMinutes=Number(end.slice(0,2))*60+Number(end.slice(3,5));
 if(date===now.day&&endMinutes>now.minutes)
  return {valid:false,message:'The overtime end time must already have elapsed.'};
 const reasonResult=validateReason(reason);
 if(!reasonResult.valid)return reasonResult;
 return {valid:true,employeeId,date,start,end,reason:reasonResult.reason,durationMinutes};
}

/** Employees from the live TimeTracker directory plus active interns (OJT),
 * both supplied by signed server reads. Intern ids are prefixed 'ojt:'. */
export function timeTrackerOtManualRoster(access={}){
 const people=(Array.isArray(access.otDirectory)?access.otDirectory:Array.isArray(access.overviewDirectory)?access.overviewDirectory:[])
  .filter(u=>u&&u.status==='active'&&typeof u.id==='string')
  .map(u=>({id:u.id,status:'active',label:String(u.display_name||'Workforce member'),intern:false}));
 const interns=(Array.isArray(access.ojtInterns)?access.ojtInterns:[])
  .filter(i=>i&&typeof i.id==='string'&&typeof i.name==='string')
  .map(i=>({id:'ojt:'+i.id,status:'active',label:i.name+' (OJT)',intern:true}));
 return [...people,...interns].sort((a,b)=>a.label.localeCompare(b.label));
}
/** Administrative OT is duration-only; the requested duration is the source of truth. */
export function validateManualDurationOvertimeDraft({
 employeeId,date,durationMinutes,reason
}={},directory=[],at=new Date()){
 if(typeof employeeId!=='string'||!directory.some(user=>user&&user.id===employeeId&&user.status==='active'))
  return {valid:false,message:'Select an active TimeTracker employee.'};
 if(!validDay(date))return {valid:false,message:'Select a valid overtime date.'};
 // No cutoff: past dates, today, or up to 7 days ahead (same as employee filing).
 if((Date.parse(date+'T00:00:00Z')-Date.parse(phtDay(at)+'T00:00:00Z'))/msDay>7)
  return {valid:false,message:'Administrative overtime can be entered up to 7 days ahead.'};
 if(!validTimeTrackerOtMinutes(durationMinutes))
  return {valid:false,message:TT_OT_DURATION_MESSAGE};
 const reasonResult=validateReason(reason);if(!reasonResult.valid)return reasonResult;
 return {valid:true,employeeId,date,durationMinutes,reason:reasonResult.reason};
}
/** Edit of an existing request: reason and exact duration only. */
export function validateOvertimeRequestEdit({durationMinutes,reason}={}){
 if(!validTimeTrackerOtMinutes(durationMinutes))return {valid:false,message:TT_OT_DURATION_MESSAGE};
 const reasonResult=validateReason(reason);if(!reasonResult.valid)return reasonResult;
 return {valid:true,durationMinutes,reason:reasonResult.reason};
}

/** Explicit intervals retain their existing server contract. Ordinary duration
 * requests remain exact-minute (1–1200), without a shift-end cutoff. */
const placementPattern=/^(0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)$/i;
const intervalMinutesMessage='Placed intervals require 1–'+TT_OT_MAX_REQUEST_MINUTES+' whole minutes.';
export const legacyPlacedOtMinutes=minutes=>Number.isInteger(minutes)&&minutes>=30&&minutes<=360&&minutes%30===0;
export function timeTrackerOtPlacement(placementTime,durationMinutes){
 const value=String(placementTime??'').trim();
 if(!value)return null;
 if(!placementPattern.test(value))throw Error('Enter a valid AM/PM time, such as 07:30 PM.');
 if(!validTimeTrackerOtMinutes(durationMinutes))
  throw Error(intervalMinutesMessage);
 const startTime=parseTimeTrackerClockInput(value);
 const [h,m]=startTime.split(':').map(Number),end=h*60+m+durationMinutes;
 const endTime=String(Math.floor(end%1440/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0');
 return {startTime,endTime,nextDay:end>=1440};
}
export function canPlaceHistoricalOvertime(request,access={},at=new Date()){
 return access.exactPlacementOtContractActive===true&&request?.canEditRequest===true&&
  ['duration-v1','manual-duration-v1'].includes(request.otPolicy)&&
  ['Submitted','Approved'].includes(request.status)&&!request.intervalStartAt&&!request.intervalEndAt&&
  validDay(request.date)&&request.date<=phtDay(at)&&validTimeTrackerOtMinutes(request.durationMinutes);
}
export function validateHistoricalOvertimePlacement(request,placementTime,at=new Date()){
 if(!validDay(request?.date))return {valid:false,message:'Select a valid historical request.'};
 try{
  const interval=timeTrackerOtPlacement(placementTime,request.durationMinutes);
  if(!interval)return {valid:false,message:'Enter the actual overtime start time.'};
  const startAt=Date.parse(request.date+'T'+interval.startTime+':00+08:00');
  const endAt=startAt+request.durationMinutes*60000;
  if(endAt>new Date(at).getTime())return {valid:false,message:'The historical interval must already have ended.'};
  return {valid:true,...interval,startAt,endAt};
 }catch(error){return {valid:false,message:error.message};}
}
function placedDraft(draft,at,manual){
 let interval;
 try{interval=timeTrackerOtPlacement(draft.placementTime,draft.durationMinutes);}
 catch(error){return {valid:false,message:error.message};}
 if(!interval)return null;
 if(!validDay(draft.date))return {valid:false,message:'Select a valid work date.'};
 const gap=(Date.parse(draft.date+'T00:00:00Z')-Date.parse(phtDay(at)+'T00:00:00Z'))/msDay;
 if(manual?gap>0:gap<-1||gap>7)return {valid:false,message:manual?'Placed administrative intervals must be on today or a past date.':'Placed intervals require yesterday or a date within the next 7 days.'};
 const startAt=Date.parse(draft.date+'T'+interval.startTime+':00+08:00');
 const endAt=startAt+draft.durationMinutes*60000;
 if((manual||gap<0)&&endAt>new Date(at).getTime())return {valid:false,message:'The placed overtime interval must already have ended.'};
 const reason=validateReason(draft.reason);
 if(!reason.valid)return reason;
 return {valid:true,date:draft.date,durationMinutes:draft.durationMinutes,reason:reason.reason,...interval,startAt,endAt};
}
export function validatePlacedEmployeeOvertimeDraft(draft={},at=new Date()){
 return placedDraft(draft,at,false)||validateDurationOvertimeDraft(draft,at);
}
export function validatePlacedManualOvertimeDraft(draft={},directory=[],at=new Date()){
 if(typeof draft.employeeId!=='string'||!directory.some(user=>user&&user.id===draft.employeeId&&user.status==='active'))
  return {valid:false,message:'Select an active TimeTracker employee.'};
 const placed=placedDraft(draft,at,true);
 return placed?{...placed,employeeId:draft.employeeId}:validateManualDurationOvertimeDraft(draft,directory,at);
}
function placementLabel(value,minutes){
 try{
  const interval=timeTrackerOtPlacement(value,minutes);
  return interval?formatTimeTrackerWallClock(interval.startTime)+' – '+formatTimeTrackerWallClock(interval.endTime)+(interval.nextDay?' (+1 day)':''):'';
 }catch{return '';}
}
function placementControl(id,value,minutes,busy,manual,hidden=false,exact=false){
 const help=manual?'A placed interval must have ended. Leave blank for exact-minute filing, including planned administrative OT.':'Leave blank for exact-minute filing, or enter an AM/PM start for a separate interval.';
 return '<label for="'+id+'"'+(hidden?' hidden':'')+'><span>Overtime placement (optional)</span><input id="'+id+'" name="placementTime" type="text" maxlength="12" placeholder="07:30 PM" value="'+esc(value)+'"'+(busy||hidden?' disabled':'')+' aria-describedby="'+id+'-help">'+
 '<small id="'+id+'-help">'+esc(help+(exact?' Placed intervals support 1–'+TT_OT_MAX_REQUEST_MINUTES+' whole minutes.':' Placed intervals currently use 30-minute increments, up to 6 hours.'))+'</small>'+
 '<small data-tt-ot-placement-preview aria-live="polite">'+esc(placementLabel(value,minutes))+'</small></label>';
}
function updatePlacementPreview(form,minutes,manual){
 const input=form.querySelector(manual?'#tt-ot-manual-placement':'#tt-ot-placement');
 if(!input)return;
 if(manual){
  const intern=String(form.querySelector('#tt-ot-manual-employee')?.value||'').startsWith('ojt:');
  const label=input.closest?.('label');
  if(label)label.hidden=intern;
  input.disabled=intern;
  if(intern)input.value='';
 }
 const value=String(input.value||'').trim(),preview=form.querySelector('[data-tt-ot-placement-preview]');
 const date=form.querySelector(manual?'#tt-ot-manual-date':'#tt-ot-date');
 const today=phtDay();
 if(date){if(manual)date.max=shiftPhtDay(today,value?0:7);else date.min=shiftPhtDay(today,value?-1:-30);}
 let error='';
 if(value){try{timeTrackerOtPlacement(value,minutes);}catch(e){error=e.message;}}
 input.setCustomValidity?.(error);
 if(preview)preview.textContent=placementLabel(value,minutes);
}

/** Records must already have been scoped by the signed server. */
export function projectTimeTrackerOtRows(rows=[]){
 if(!Array.isArray(rows)||rows.length>25000)throw Error('Invalid authorized OT records');
 return rows.filter(r=>r&&typeof r.id==='string'&&validDay(r.date)&&
  ['Draft','Submitted','Approved','Rejected'].includes(r.status)).map(r=>{
  const submissionSource=r.submissionSource==='manual_admin'?'manual_admin':'employee';
  const otPolicy=['duration-v1','manual-duration-v1'].includes(r.otPolicy)?r.otPolicy:'legacy-range';
  const durationMinutes=Number.isInteger(r.durationMinutes)&&r.durationMinutes>=0&&
   r.durationMinutes<=TT_OT_MAX_REQUEST_MINUTES?r.durationMinutes:null;
  const attendanceCredit=['duration-v1','manual-duration-v1'].includes(otPolicy)&&r.status==='Approved'&&
   Number.isSafeInteger(r.attendanceCredit?.actualMinutes)&&r.attendanceCredit.actualMinutes>=0&&
   Number.isSafeInteger(r.attendanceCredit?.payableMinutes)&&r.attendanceCredit.payableMinutes>=0&&
   r.attendanceCredit.payableMinutes<=r.attendanceCredit.actualMinutes&&
   r.attendanceCredit.payableMinutes<=durationMinutes?
   Object.freeze({actualMinutes:r.attendanceCredit.actualMinutes,payableMinutes:r.attendanceCredit.payableMinutes}):null;
  return Object.freeze({
   id:r.id.slice(0,140),ownerId:String(r.ownerId||'').slice(0,48),
   name:String(r.name||'Signed employee').slice(0,100),date:r.date,status:r.status,
   canWithdraw:r.status==='Submitted'&&r.canWithdraw===true,
   canEditRequest:['Submitted','Approved','Rejected'].includes(r.status)&&r.canEditRequest===true,
   // Signed server flag: does the employee/intern have any log on this date?
   attendanceFound:typeof r.attendanceFound==='boolean'?r.attendanceFound:null,
   canDeleteRequest:['Submitted','Approved','Rejected'].includes(r.status)&&r.canDeleteRequest===true,
   decidedAt:typeof r.decidedAt==='string'&&Number.isFinite(Date.parse(r.decidedAt))?r.decidedAt:null,
   submittedAt:typeof r.submittedAt==='string'&&Number.isFinite(Date.parse(r.submittedAt))?r.submittedAt:null,
   decidedBy:typeof r.decidedBy==='string'?r.decidedBy:null,
   submittedBy:typeof r.submittedBy==='string'?r.submittedBy:null,
   submittedByName:String(r.submittedByName||'').slice(0,100),
   filedByName:typeof r.filedByName==='string'?r.filedByName.slice(0,100):'',
   reviewerName:typeof r.reviewerName==='string'?r.reviewerName.slice(0,100):'',
   submissionSource,isManual:submissionSource==='manual_admin',otPolicy,
   attendanceRecordId:typeof r.attendanceRecordId==='string'?r.attendanceRecordId:null,
   attendanceClockInAt:typeof r.attendanceClockInAt==='string'?r.attendanceClockInAt:null,
   intervalStartAt:typeof r.intervalStartAt==='string'&&Number.isFinite(Date.parse(r.intervalStartAt))?r.intervalStartAt:null,
   intervalEndAt:typeof r.intervalEndAt==='string'&&Number.isFinite(Date.parse(r.intervalEndAt))?r.intervalEndAt:null,
   canEditDecision:['Approved','Rejected'].includes(r.status)&&r.canEditDecision===true&&
    typeof r.decidedAt==='string'&&Number.isFinite(Date.parse(r.decidedAt)),
   canReviewOt:r.canReviewOt===true,
   canReviewDuration:(otPolicy==='duration-v1'||otPolicy==='manual-duration-v1')&&
    (r.canReviewDuration===true||r.canReviewOt===true),
   attendanceCredit,durationMinutes,paidMinutes:timeTrackerOtPaidMinutes(durationMinutes),
   task:String(r.task||'').slice(0,500),
   searchText:[String(r.name||'Signed employee'),String(r.task||''),r.date].join(' ').toLocaleLowerCase()
  });
 });
}
export function timeTrackerOtMetrics(rows=[],filters={},at=new Date()){
 const opts={...TT_OT_DEFAULT_FILTERS,...filters},week=timeTrackerOtWeek(opts.weekOffset,at);
 const period=timeTrackerOtPeriod(opts,at);
 const projected=projectTimeTrackerOtRows(rows);
 const all=projected.filter(r=>r.date>=period.start&&r.date<=period.end);
 const today=phtDay(at);
 const filedToday=projected.filter(r=>r.status!=='Draft'&&r.submittedAt&&phtDay(new Date(r.submittedAt))===today);
 const approved=all.filter(r=>r.status==='Approved');
 const rejected=all.filter(r=>r.status==='Rejected');
 const submitted=all.filter(r=>r.status==='Submitted');
 const minutes=approved.reduce((n,r)=>n+(r.durationMinutes||0),0);
 const status=TT_OT_STATUS_FILTERS.includes(opts.status)?opts.status:'Today';
 const query=String(opts.search||'').toLowerCase().trim().slice(0,120);
 const statusRows=status==='Today'?[...filedToday]:all.filter(r=>r.status!=='Draft'&&(status==='All'||r.status===status));
 const order=(a,b)=>a.date.localeCompare(b.date)||String(a.submittedAt||'').localeCompare(String(b.submittedAt||''));
 statusRows.sort((a,b)=>opts.sort==='oldest'?order(a,b):order(b,a));
 const visible=statusRows.filter(r=>!query||r.searchText.includes(query));
 const owners=new Map();
 for(const r of all)owners.set(r.name,(owners.get(r.name)||0)+1);
 return {week,period,all,status,statusRows,visible,search:query,approvedMinutes:minutes,submitted:submitted.length,
  filedToday:filedToday.length,
  approvedPaidMinutes:approved.reduce((n,r)=>n+(r.paidMinutes||0),0),
  approved:approved.length,rejected:rejected.length,
  pendingMinutes:submitted.reduce((n,r)=>n+(r.durationMinutes||0),0),
  rejectedMinutes:rejected.reduce((n,r)=>n+(r.durationMinutes||0),0),
  approvalRate:approved.length+rejected.length?
   Math.round(100*approved.length/(approved.length+rejected.length)):null,
  byDay:week.days.map(day=>approved.filter(r=>r.date===day)
   .reduce((sum,r)=>sum+(r.durationMinutes||0),0)),
  owners:[...owners].sort((a,b)=>b[1]-a[1]).slice(0,5)};
}
const row=(r,access,query='',expandedRequestIds=[],otContractActive=false)=>{
 const initials=r.name.trim().split(/\s+/).slice(0,2).map(v=>v[0]||'').join('').toUpperCase();
 const canReview=r.status==='Submitted'&&r.canReviewOt===true;
 const directory=Array.isArray(access?.otDirectory)?access.otDirectory:Array.isArray(access?.overviewDirectory)?access.overviewDirectory:[];
 const decider=r.reviewerName||directory.find(u=>u.id===r.decidedBy)?.display_name;
 const filer=r.filedByName||(r.isManual?(access?.manualOtManager===true?r.submittedByName:''):r.submittedByName||(!r.submittedBy||r.ownerId==='cloud:'+r.submittedBy?r.name:''));
 const decisionLabel=r.status==='Approved'?'Approved by':r.status==='Rejected'?'Rejected by':'Decision';
 return '<article class="tt-ot-request tt-ot-reference-row" data-request-id="'+esc(r.id)+'" data-search-text="'+esc(r.searchText)+'"'+
  (query&&!r.searchText.includes(query)?' hidden':'')+'>'+
  '<div class="tt-ot-reference-person"><span class="tt-ot-reference-avatar" aria-hidden="true">'+memberAvatarContent(initials,r.ownerId??r.userId??r.user_id)+'</span>'+
   '<span class="tt-ot-reference-person-text"><strong>'+esc(r.name)+'</strong>'+
   (r.submittedAt?'<small class="tt-ot-filed">Filed <time datetime="'+esc(r.submittedAt)+'">'+esc(timeTrackerOtWhen(r.submittedAt))+'</time></small>':'')+
   '</span></div>'+
  '<span class="tt-ot-reference-date">'+esc(fmt(r.date))+
   (r.intervalStartAt&&r.intervalEndAt?'<small>'+esc(formatTimeTrackerClock(r.intervalStartAt))+'–'+esc(formatTimeTrackerClock(r.intervalEndAt))+(new Date(r.intervalEndAt).toLocaleDateString('en-CA',{timeZone:'Asia/Manila'})!==r.date?' (+1 day)':'')+'</small>':'')+'</span>'+
  '<div class="tt-ot-reference-reason"><small>Reason</small><span>'+esc(r.task||'—')+'</span>'+
   (r.attendanceFound===false?'<em class="tt-ot-no-log" title="No attendance log exists for this employee on this date. The request can still be approved or rejected.">No log found</em>':'')+'</div>'+
  '<strong class="tt-ot-reference-hours">'+esc(minutesLabel(r.durationMinutes).trim())+'</strong>'+
  '<strong class="tt-ot-reference-final tt-ot-final-'+r.status.toLowerCase()+'" title="'+esc(
   r.paidMinutes!==null&&r.paidMinutes<r.durationMinutes?'Requested minus the 30-minute break (4 hours or more)':'No break deduction under 4 hours')+'">'+
   esc(r.paidMinutes===null?'—':minutesLabel(r.paidMinutes).trim())+'</strong>'+
  '<div class="tt-ot-reference-attribution tt-ot-reference-filer"><small>Filed by</small><span>'+esc(filer||'Name unavailable')+'</span>'+(r.isManual?' <em class="tt-ot-manual-badge">Manual Entry</em>':'')+'</div>'+
  '<div class="tt-ot-reference-attribution tt-ot-reference-reviewer"><small>'+esc(decisionLabel)+'</small><span>'+esc(r.status==='Submitted'?'Awaiting review':decider||'Name unavailable')+'</span>'+
   (r.status!=='Submitted'&&r.decidedAt?'<small class="tt-ot-decided"><time datetime="'+esc(r.decidedAt)+'">'+esc(timeTrackerOtWhen(r.decidedAt))+'</time></small>':'')+'</div>'+
  '<span class="tt-ot-pill tt-ot-'+r.status.toLowerCase()+'">'+esc(r.status==='Submitted'?'Pending':r.status)+'</span>'+
  '<div class="tt-ot-reference-actions">'+rowMenu(r,[
   ...(canReview?[['tt-ot-approve','Approve'],['tt-ot-reject','Reject']]:[]),
   ...(r.canEditRequest&&otContractActive?[['tt-ot-edit-request','Edit']]:[]),
   ...(r.canEditDecision&&otContractActive?[['tt-ot-edit','Change decision']]:[]),
   ...(r.canDeleteRequest&&otContractActive?[['tt-ot-delete','Delete']]:
    r.canWithdraw&&otContractActive?[['tt-ot-withdraw','Remove']]:[])],otContractActive)+
  '</div>'+
  (expandedRequestIds.includes(r.id)?'<section class="tt-ot-detail" aria-label="Selected overtime request"><strong>Selected request</strong><p>'+esc(r.task||'Not supplied')+'</p></section>':'')+
  '</article>';
};
/**
 * CP-TT-OT-ROW-MENU-01: one "More actions" button per row; Approve, Reject, Edit,
 * Change decision and Delete/Remove open in its menu, only for users allowed to use them.
 * Items keep their data-action/data-id, so the app's handlers are unchanged. The shared
 * dropdown manager handles outside click, Escape, focus and placement.
 */
function rowMenu(r,items,otContractActive){
 if(!items.length)return '';
 const tip=!otContractActive?' title="Signed OT contract unavailable"':'';
 return '<details class="tt-ot-row-menu">'+
  '<summary class="tt-ot-row-menu-trigger" aria-label="'+esc('More actions · '+r.name)+'" title="More actions">'+TT_OT_ACTION_ICONS['tt-ot-more']+'</summary>'+
  '<div class="tt-ot-row-menu-panel" role="menu" aria-label="'+esc('Overtime request actions · '+r.name)+'">'+
  items.map(([action,label])=>'<button type="button" role="menuitem" class="tt-ot-row-menu-item tt-ot-row-menu-'+action.replace(/^tt-ot-/,'')+'"'+
   ' data-action="'+action+'" data-id="'+esc(r.id)+'" aria-label="'+esc(label+' · '+r.name)+'"'+tip+(!otContractActive?' disabled':'')+'>'+
   (TT_OT_ACTION_ICONS[action]||'')+'<span>'+esc(label)+'</span></button>').join('')+
  '</div></details>';
}
const ttOtIcon=path=>'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+path+'</svg>';
/** Compact icon actions for the OT table: label stays available to assistive tech and tooltips. */
const TT_OT_ACTION_ICONS=Object.freeze({
 'tt-ot-more':ttOtIcon('<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
 'tt-ot-approve':ttOtIcon('<path d="M20 6 9 17l-5-5"/>'),
 'tt-ot-reject':ttOtIcon('<path d="M18 6 6 18M6 6l12 12"/>'),
 'tt-ot-place-request':ttOtIcon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
 'tt-ot-edit-request':ttOtIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
 'tt-ot-edit':ttOtIcon('<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/>'),
 'tt-ot-delete':ttOtIcon('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
 'tt-ot-withdraw':ttOtIcon('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>')
});
const shiftPhtDay=(day,offset)=>new Date(Date.parse(day+'T00:00:00Z')+offset*msDay).toISOString().slice(0,10);
export function timeTrackerOtDurationLabel(minutes){
 if(!Number.isInteger(minutes)||minutes<0||minutes>TT_OT_MAX_REQUEST_MINUTES)return '—';
 const hours=Math.floor(minutes/60),remaining=minutes%60;
 return hours?hours+' hr '+String(remaining).padStart(2,'0')+' min':remaining+' min';
}
/** Exact Hours + Minutes inputs. Hours keeps its historical id for compatibility. */
function durationInputs(prefix,minutes,busy=false){
 const valid=validTimeTrackerOtMinutes(minutes);
 const hours=valid?Math.floor(minutes/60):'',mins=valid?minutes%60:'';
 const dis=busy?' disabled':'';
 return '<div class="tt-ot-duration-fields" role="group" aria-label="Requested overtime (hours and minutes)">'+
  '<label for="'+prefix+'-hours"><span>Hours</span><input id="'+prefix+'-hours" name="durationHours" type="number" inputmode="numeric" min="0" max="'+TT_OT_MAX_REQUEST_HOURS+'" step="1" required'+dis+' value="'+esc(hours)+'" aria-label="Requested overtime hours"></label>'+
  '<label for="'+prefix+'-minutes"><span>Minutes</span><input id="'+prefix+'-minutes" name="durationMinutes" type="number" inputmode="numeric" min="0" max="59" step="1"'+dis+' value="'+esc(mins)+'" placeholder="0" aria-label="Requested overtime minutes"></label></div>';
}
function syncDurationValidity(form,prefix){
 const hoursInput=form.querySelector('#'+prefix+'-hours');
 const minutesInput=form.querySelector('#'+prefix+'-minutes');
 const raw=String(hoursInput?.value??'')+String(minutesInput?.value??'');
 const minutes=timeTrackerOtFormMinutes(form,prefix);
 const invalid=raw!==''&&minutes===null;
 for(const input of [hoursInput,minutesInput]){
  if(!input)continue;
  input.setCustomValidity(invalid&&input===hoursInput?TT_OT_DURATION_MESSAGE:'');
  if(invalid)input.setAttribute?.('aria-invalid','true');else input.removeAttribute?.('aria-invalid');
 }
 return minutes;
}
export function updateTimeTrackerOvertimePreview(form,requests,ownerId){
 if(!form||form.id!=='tt-ot-form')return false;
 const minutes=syncDurationValidity(form,'tt-ot-duration');
 const duration=form.querySelector('[data-tt-ot-duration-value]');
 const progress=form.querySelector('[data-tt-ot-duration-progress]');
 const message=form.querySelector('[data-tt-ot-duration-message]');
 if(duration)duration.textContent=minutes===null?'—':timeTrackerOtDurationLabel(minutes);
 if(progress){
  progress.value=minutes===null?0:minutes;
  progress.setAttribute('aria-valuetext',minutes===null?'Duration not selected':timeTrackerOtDurationLabel(minutes)+' of '+TT_OT_MAX_REQUEST_HOURS+' hours');
 }
 if(message)message.textContent=minutes===null?TT_OT_DURATION_MESSAGE:
  timeTrackerOtDurationLabel(TT_OT_MAX_REQUEST_MINUTES-minutes)+' remaining within the '+TT_OT_MAX_REQUEST_HOURS+'-hour maximum.';
 const paid=form.querySelector('[data-tt-ot-paid]');
 if(paid)paid.textContent=timeTrackerOtPaidText(minutes);
 const reasonInput=form.querySelector('#tt-ot-reason');
 const reason=reasonInput?.value||'';
 if(reasonInput){
  const invalid=reason.length>0&&reason.trim().length<10;
  reasonInput.setCustomValidity(invalid?'Enter at least 10 characters for the overtime reason.':'');
  if(invalid)reasonInput.setAttribute('aria-invalid','true');
  else reasonInput.removeAttribute('aria-invalid');
 }
 const count=form.querySelector('[data-tt-ot-reason-count]');
 if(count)count.textContent=reason.length+' / 500';
 updatePlacementPreview(form,minutes,false);
 syncExistingOtNotice(form,requests,ownerId,form.querySelector('#tt-ot-date')?.value);
 return true;
}
function requestForm({date='',reason='',durationMinutes=null,recordId=''}={},now=new Date(),otContractActive=false,busy=false,durationMode=false,internSessions=null,requests=[],ownerId='',selfName=''){
 const selectedDate=date||phtDay(now);
 const amount=validTimeTrackerOtMinutes(durationMinutes)?durationMinutes:null;
 const filing=timeTrackerOtFilingAvailability({otContractActive,durationOtContractActive:durationMode},busy);
 const disabled=!filing.canSubmit;
 return '<div class="tt-ot-backdrop" data-tt-ot-backdrop>'+
  '<section class="tt-ot-modal" role="dialog" aria-modal="true" tabindex="-1"'+(busy?' aria-busy="true"':'')+' aria-labelledby="tt-ot-modal-title" aria-describedby="tt-ot-modal-description">'+
   '<header class="tt-ot-modal-header"><div>'+
    '<h3 id="tt-ot-modal-title">File Overtime</h3>'+
    '<p id="tt-ot-modal-description">Request approval for hours beyond the regular shift.</p></div>'+
    '<button type="button" data-action="tt-ot-close" aria-label="Close overtime request"'+(busy?' disabled':'')+'>×</button></header>'+
   '<form id="tt-ot-form"><div class="tt-ot-form-grid"><label class="tt-ot-self-employee" for="tt-ot-self-employee"><span>Employee</span><input id="tt-ot-self-employee" type="text" value="'+esc(selfName||'Myself')+'" readonly aria-label="Employee: '+esc(selfName||'Myself')+'"></label>'+
    (Array.isArray(internSessions)?
     '<label>Attendance session<select name="recordId" required><option value="">Select a session</option>'+
      internSessions.map(r=>'<option value="'+esc(r.id)+'"'+(r.id===recordId?' selected':'')+'>'+
       esc(formatTimeTrackerDateTime(r.clockIn))+' · '+esc(r.status)+'</option>').join('')+'</select></label>':
     '<label class="tt-ot-date-field" for="tt-ot-date"><span>Overtime date</span>'+
      '<input id="tt-ot-date" name="date" type="date" required'+(busy?' disabled':'')+' min="'+esc(shiftPhtDay(phtDay(now),-30))+
      '" max="'+esc(shiftPhtDay(phtDay(now),7))+'" value="'+esc(selectedDate)+'" aria-describedby="tt-ot-date-help">'+
      '<small id="tt-ot-date-help">Select the Philippine work date of the shift. You can file before, during or after your shift. Once approved, the hours are added to that day’s log: an active session clocks out automatically at the end of the shift plus the paid overtime.</small></label>')+
    '<section class="tt-ot-schedule" aria-labelledby="tt-ot-schedule-title">'+
     '<h4 id="tt-ot-schedule-title" class="tt-ot-duration-title">Overtime duration</h4>'+
     durationInputs('tt-ot-duration',amount,busy)+
     '<div class="tt-ot-duration" aria-label="Requested overtime duration">'+
      '<div class="tt-ot-duration-top"><span>Total overtime</span><strong data-tt-ot-duration-value>'+
       esc(amount===null?'—':timeTrackerOtDurationLabel(amount))+'</strong></div>'+
      '<progress data-tt-ot-duration-progress max="'+TT_OT_MAX_REQUEST_MINUTES+'" value="'+(amount===null?0:amount)+
       '" aria-label="Requested overtime against the '+TT_OT_MAX_REQUEST_HOURS+'-hour maximum" aria-valuetext="'+
       esc(amount===null?'Duration not selected':timeTrackerOtDurationLabel(amount)+' of '+TT_OT_MAX_REQUEST_HOURS+' hours')+'"></progress>'+
      '<div class="tt-ot-duration-foot"><small>Exact minutes · '+TT_OT_MAX_REQUEST_HOURS+'-hour maximum</small><small data-tt-ot-duration-message aria-live="polite">'+
       esc(amount===null?TT_OT_DURATION_MESSAGE:timeTrackerOtDurationLabel(TT_OT_MAX_REQUEST_MINUTES-amount)+' remaining within the '+TT_OT_MAX_REQUEST_HOURS+'-hour maximum.')+
       '</small></div></div>'+paidLine(amount)+'</section>'+
    (Array.isArray(internSessions)?'':existingOtNotice(requests,ownerId,selectedDate))+
    '<label class="tt-ot-reason" for="tt-ot-reason"><span>Reason for overtime</span>'+
     '<textarea id="tt-ot-reason" name="reason" maxlength="500" rows="3" required'+(busy?' disabled':'')+' placeholder="Briefly explain the work that needs to be completed…" aria-describedby="tt-ot-reason-help tt-ot-reason-count">'+esc(reason)+'</textarea>'+
     '<span class="tt-ot-reason-meta"><small id="tt-ot-reason-help">Provide at least 10 characters, up to 500.</small>'+
      '<small data-tt-ot-reason-count aria-live="polite">'+String(reason).length+' / 500</small></span></label></div>'+
   '<p class="tt-ot-gate" role="status">'+esc(filing.reason||
     'Your request will be sent to the authorized OT approval queue for your department head, HR, or Admin review.')+'</p>'+
    (!busy&&!filing.canSubmit?'<button type="button" data-action="tt-refresh">Refresh overtime</button>':'')+
   '<footer class="tt-ot-modal-footer"><button type="button" data-action="tt-ot-close"'+(busy?' disabled':'')+'>Cancel</button>'+
    '<button type="submit"'+(disabled?' disabled':'')+'>'+(busy?'Submitting…':'File Overtime')+'</button></footer></form>'+
  '</section></div>';
}
function manualRequestForm({employeeId=null,date='',durationMinutes=null,reason=''}={},access={},now=new Date(),busy=false,requests=[],selfName=''){
 const directory=Array.isArray(access.otDirectory)?access.otDirectory:Array.isArray(access.overviewDirectory)?access.overviewDirectory:[];
 const canManage=access.manualOtManager===true;
 if(!canManage)return '';
 const filing=timeTrackerOtFilingAvailability(access,busy,true);
 const enabled=filing.canSubmit;
 const self=typeof access.userId==='string'?access.userId:'';
 // The signed-in user files for themselves by default; others are a choice away.
 const chosen=employeeId===null||employeeId===undefined?self:employeeId;
 const roster=timeTrackerOtManualRoster(access).filter(user=>user.id!==self);
 const selfOption=self?'<option value="'+esc(self)+'"'+(chosen===self?' selected':'')+'>'+
  esc((selfName||directory.find(u=>u.id===self)?.display_name||'Myself')+' (you)')+'</option>':'';
 const options=selfOption+roster
  .map(user=>'<option value="'+esc(user.id)+'"'+(chosen===user.id?' selected':'')+'>'+esc(user.label)+'</option>').join('');
 const amount=validTimeTrackerOtMinutes(durationMinutes)?durationMinutes:null;
 const intern=String(chosen).startsWith('ojt:');
 const maxDate=shiftPhtDay(phtDay(now),7);
 return '<div class="tt-ot-backdrop" data-tt-ot-backdrop><section class="tt-ot-modal tt-ot-manual-section" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="tt-ot-modal-title">'+
  '<header class="tt-ot-modal-header"><div><span class="tt-ot-modal-eyebrow">ADMINISTRATIVE ENTRY · System Admin / HR</span><h3 id="tt-ot-modal-title">File Overtime</h3><p>File overtime for yourself, or choose another employee to file on their behalf.</p></div>'+
  '<button type="button" data-action="tt-ot-close" aria-label="Close overtime request"'+(busy?' disabled':'')+'>×</button></header>'+
  '<form id="tt-ot-manual-form"><div class="tt-ot-form-grid">'+
  '<label>Employee<select id="tt-ot-manual-employee" required'+(busy?' disabled':'')+'>'+options+'</select></label>'+
  '<label>Overtime date<input id="tt-ot-manual-date" type="date" required max="'+esc(maxDate)+'" value="'+esc(date)+'"'+(busy?' disabled':'')+'><small>Any past Philippine work date, today, or up to 7 days ahead.</small></label>'+
  '<div class="tt-ot-duration-field"><span>Requested overtime</span>'+durationInputs('tt-ot-manual-duration',amount,busy)+'</div>'+
  '<div class="tt-ot-reference-duration"><span>Total overtime</span><strong data-tt-ot-manual-duration aria-live="polite">'+esc(amount===null?'—':minutesLabel(amount).trim())+'</strong></div>'+
  paidLine(amount)+
  existingOtNotice(requests,manualOtOwnerId(chosen),date)+
  '<label>Reason<textarea id="tt-ot-manual-reason" maxlength="500" rows="3" required'+(busy?' disabled':'')+'>'+esc(reason)+'</textarea></label>'+
  '<div class="tt-ot-reason-chips">'+['Client support','Month-end reporting','Maintenance work'].map(v=>'<button type="button" data-action="tt-ot-reason" data-reason="'+esc(v)+'"'+(busy?' disabled':'')+'>'+esc(v)+'</button>').join('')+'</div>'+
  '<p class="tt-ot-gate" role="status">'+esc(filing.reason||
    'Manual entries follow the normal approval workflow. Once approved, the hours are added to the employee’s log for that date; an active session clocks out automatically at the end of the shift plus the paid overtime.')+'</p>'+
   (!busy&&!enabled?'<button type="button" data-action="tt-refresh">Refresh overtime</button>':'')+'</div>'+
  '<footer class="tt-ot-modal-footer"><button type="button" data-action="tt-ot-close"'+(busy?' disabled':'')+'>Cancel</button><button type="submit"'+(enabled?'':' disabled')+'>File Overtime</button></footer></form></section></div>';
}
export function updateTimeTrackerManualOtPreview(form,requests){
 if(!form||!['tt-ot-manual-form','tt-ot-edit-form'].includes(form.id))return false;
 const prefix=form.id==='tt-ot-edit-form'?'tt-ot-edit-duration':'tt-ot-manual-duration';
 const minutes=syncDurationValidity(form,prefix);
 const label=form.querySelector('[data-tt-ot-manual-duration]');
 if(label)label.textContent=minutes===null?'—':minutesLabel(minutes).trim();
 const paid=form.querySelector('[data-tt-ot-paid]');
 if(paid)paid.textContent=timeTrackerOtPaidText(minutes);
 if(form.id==='tt-ot-manual-form'){
  updatePlacementPreview(form,minutes,true);
  syncExistingOtNotice(form,requests,manualOtOwnerId(form.querySelector('#tt-ot-manual-employee')?.value),
   form.querySelector('#tt-ot-manual-date')?.value);
 }
 return true;
}
/** Edit reason and exact duration of an existing request. */
function editRequestForm(request,{durationMinutes=null,reason=null}={},busy=false){
 if(!request)return '';
 const amount=validTimeTrackerOtMinutes(durationMinutes)?durationMinutes:request.durationMinutes;
 const text=reason===null?request.task:reason;
 const dis=busy?' disabled':'';
 const note=request.status==='Approved'?
  'This request is approved. Saving a new duration updates the employee’s attendance log: the previous overtime is removed and the new overtime is applied.':
  request.status==='Rejected'?'This request is rejected. Changes are recorded; no hours are added unless it is approved.':
  'Changes are recorded in the overtime audit history.';
 return '<div class="tt-ot-backdrop" data-tt-ot-backdrop><section class="tt-ot-modal" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="tt-ot-modal-title">'+
  '<header class="tt-ot-modal-header"><div><h3 id="tt-ot-modal-title">Edit overtime request</h3><p>'+esc(request.name)+' · '+esc(fmt(request.date))+' · '+esc(request.status==='Submitted'?'Pending':request.status)+'</p></div>'+
  '<button type="button" data-action="tt-ot-close" aria-label="Close overtime editor"'+dis+'>×</button></header>'+
  '<form id="tt-ot-edit-form" data-request-id="'+esc(request.id)+'"><div class="tt-ot-form-grid">'+
  '<div class="tt-ot-duration-field"><span>Requested overtime</span>'+durationInputs('tt-ot-edit-duration',amount,busy)+'</div>'+
  '<div class="tt-ot-reference-duration"><span>Total overtime</span><strong data-tt-ot-manual-duration aria-live="polite">'+esc(validTimeTrackerOtMinutes(amount)?minutesLabel(amount).trim():'—')+'</strong></div>'+
  paidLine(validTimeTrackerOtMinutes(amount)?amount:null)+
  '<label for="tt-ot-edit-reason"><span>Reason</span><textarea id="tt-ot-edit-reason" maxlength="500" rows="3" required'+dis+'>'+esc(text)+'</textarea></label>'+
  '<p class="tt-ot-gate" role="status">'+esc(note)+'</p></div>'+
  '<footer class="tt-ot-modal-footer"><button type="button" data-action="tt-ot-close"'+dis+'>Cancel</button><button type="submit"'+dis+'>'+(busy?'Saving…':'Save changes')+'</button></footer></form></section></div>';
}
/** Permanent-deletion warning (System Admin / HR delete, or the creator removing a pending request). */
function deleteConfirmDialog(request,kind='delete',busy=false){
 if(!request)return '';
 const dis=busy?' disabled':'';
 const status=request.status==='Submitted'?'pending':request.status.toLowerCase();
 const effect=request.status==='Approved'?
  '<li>The '+esc(minutesLabel(request.paidMinutes??request.durationMinutes).trim())+' of final overtime is taken off the attendance log of '+esc(request.name)+' for '+esc(fmt(request.date))+'.</li>':'';
 return '<div class="tt-ot-backdrop" data-tt-ot-backdrop><section class="tt-ot-modal tt-ot-delete-dialog" role="alertdialog" aria-modal="true" tabindex="-1" aria-labelledby="tt-ot-delete-title" aria-describedby="tt-ot-delete-body">'+
  '<header class="tt-ot-modal-header"><div><span class="tt-ot-modal-eyebrow tt-ot-danger-eyebrow">Permanent deletion</span>'+
   '<h3 id="tt-ot-delete-title">'+(kind==='withdraw'?'Remove this overtime request?':'Delete this overtime request?')+'</h3>'+
   '<p>'+esc(request.name)+' · '+esc(fmt(request.date))+' · '+esc(minutesLabel(request.durationMinutes).trim())+' requested · '+esc(status)+'</p></div>'+
   '<button type="button" data-action="tt-ot-close" aria-label="Cancel deletion"'+dis+'>×</button></header>'+
  '<div class="tt-ot-delete-body" id="tt-ot-delete-body"><p class="tt-ot-delete-warning"><strong>This permanently deletes the request from the database. It cannot be recovered.</strong></p>'+
   '<ul>'+effect+'<li>An audit entry is kept (who deleted it, when, the employee, date and hours).</li></ul></div>'+
  '<footer class="tt-ot-modal-footer"><button type="button" data-action="tt-ot-close"'+dis+'>Cancel</button>'+
   '<button type="button" class="tt-ot-danger" data-action="tt-ot-delete-confirm" data-id="'+esc(request.id)+'" data-kind="'+(kind==='withdraw'?'withdraw':'delete')+'"'+dis+'>'+
   (busy?'Deleting…':'Delete permanently')+'</button></footer></section></div>';
}
function placeRequestForm(request,{placementTime=''}={},busy=false){
 if(!request)return '';
 const dis=busy?' disabled':'';
 return '<div class="tt-ot-backdrop" data-tt-ot-backdrop><section class="tt-ot-modal" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="tt-ot-modal-title">'+
 '<header class="tt-ot-modal-header"><div><h3 id="tt-ot-modal-title">Record actual overtime interval</h3><p>'+esc(request.name)+' · '+esc(fmt(request.date))+' · '+esc(minutesLabel(request.durationMinutes))+'</p></div>'+
 '<button type="button" data-action="tt-ot-close" aria-label="Close interval editor"'+dis+'>×</button></header>'+
 '<form id="tt-ot-place-form" data-request-id="'+esc(request.id)+'"><div class="tt-ot-form-grid">'+
 '<label for="tt-ot-historical-start"><span>Actual start time (AM/PM)</span><input id="tt-ot-historical-start" maxlength="12" required value="'+esc(placementTime)+'" placeholder="07:30 PM"'+dis+'></label>'+
 '<p class="tt-ot-gate">Use the actual historical time. The existing duration, approval and attendance association remain unchanged.</p></div>'+
 '<footer class="tt-ot-modal-footer"><button type="button" data-action="tt-ot-close"'+dis+'>Cancel</button><button type="submit"'+dis+'>'+(busy?'Saving…':'Record interval')+'</button></footer></form></section></div>';
}
export function renderTimeTrackerOvertime({
 requests=[],access={},filters={},expandedRequestIds=[],modalOpen=false,form={},now=new Date(),busy=false,selfName=''
}={}){
 const opts={...TT_OT_DEFAULT_FILTERS,...filters},m=timeTrackerOtMetrics(requests,opts,now);
 const statuses=[['Today','Filed today',m.filedToday],['All','All',m.submitted+m.approved+m.rejected],['Submitted','Pending',m.submitted],['Approved','Approved',m.approved],['Rejected','Rejected',m.rejected]];
 const canManage=access.manualOtManager===true;
 const filing=timeTrackerOtFilingAvailability(access,busy);
 const manualFiling=timeTrackerOtFilingAvailability(access,busy,true);
 const disabled=availability=>availability.canOpen?'':' disabled title="'+esc(availability.reason)+'"';
 const metric=(label,value,detail,cls='')=>'<article class="tt-ot-reference-metric '+cls+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></article>';
 return '<section class="tt-overtime tt-overtime-command tt-ot-reference" aria-label="TimeTracker overtime requests">'+
 '<header class="tt-ot-reference-header"><div><h3>Overtime</h3><p>Review and file overtime requests.</p></div></header>'+
 (Array.isArray(access.otApprovalDepartments)&&access.otApprovalDepartments.length
  ?'<p class="tt-ot-gate" role="note"><strong>Department approval</strong> You approve overtime for '+
   esc(access.otApprovalDepartments.join(', '))+
   (access.otSelfApprover===true?', and your own requests.':'.')+'</p>':'')+
 '<div class="tt-ot-file-bar">'+
 '<button type="button" class="tt-ot-reference-primary tt-ot-file-button" data-action="'+(canManage?'tt-ot-manual-open':'tt-ot-open')+'"'+
  disabled(canManage?manualFiling:filing)+'>+ File Overtime</button>'+
 '<button type="button" class="tt-ot-reference-secondary" data-action="tt-refresh" aria-label="Refresh overtime"'+(busy?' disabled':'')+'>↻</button></div>'+
 '<p class="tt-ot-break-policy" role="note"><strong>30-minute break policy</strong> '+esc(TT_OT_PAID_POLICY)+
  ' Final OT hours are what is added to the attendance log.</p>'+
 (busy||access.ojtReadOnly===true?'<p class="tt-ot-gate" role="status">'+esc(filing.reason)+'</p>':'')+
 '<div class="tt-ot-reference-metrics">'+metric('Requested',minutesLabel(m.approvedMinutes+m.pendingMinutes+m.rejectedMinutes).trim(),(m.submitted+m.approved+m.rejected)+' requests')+
 metric('Approved (final)',minutesLabel(m.approvedPaidMinutes).trim(),m.approved+' requests · '+minutesLabel(m.approvedMinutes).trim()+' requested')+
 metric('Awaiting approval',minutesLabel(m.pendingMinutes).trim(),m.submitted+' requests','tt-ot-reference-pending')+
 metric('Rejected',minutesLabel(m.rejectedMinutes).trim(),m.rejected+' requests')+'</div>'+
 '<section class="tt-ot-reference-table" aria-label="Overtime records"><div class="tt-ot-reference-week">'+
 '<div class="tt-ot-reference-week-nav"><button type="button" data-action="tt-ot-prev" aria-label="Previous week"'+(opts.weekOffset<=-TT_OT_MAX_WEEK_OFFSET?' disabled':'')+'>‹</button>'+
 '<strong data-tt-ot-period'+(m.period.custom?' class="is-custom-range"':'')+'>'+esc(m.period.label)+'</strong><button type="button" data-action="tt-ot-next" aria-label="Next week"'+(opts.weekOffset>=TT_OT_MAX_WEEK_OFFSET?' disabled':'')+'>›</button>'+
 '<button type="button" data-action="tt-ot-current"'+(!m.period.custom&&opts.weekOffset===0?' aria-pressed="true"':'')+'>This Week</button></div>'+
 '<form id="tt-ot-range-form" class="tt-ot-reference-range" aria-label="Filter by date range">'+
  '<label for="tt-ot-range-from">From</label><input id="tt-ot-range-from" name="from" type="date" value="'+esc(m.period.custom?m.period.start:'')+'">'+
  '<label for="tt-ot-range-to">To</label><input id="tt-ot-range-to" name="to" type="date" value="'+esc(m.period.custom?m.period.end:'')+'">'+
  '<button type="submit">Apply</button>'+
  (m.period.custom?'<button type="button" data-action="tt-ot-range-clear">Clear</button>':'')+'</form></div>'+
 '<div class="tt-ot-reference-filters">'+
 '<div class="tt-ot-reference-search"><input id="tt-ot-search" type="search" aria-label="Search employee or reason" maxlength="120" placeholder="Search employee…" value="'+esc(opts.search)+'"></div>'+
 '<div class="tt-ot-tabs">'+statuses.map(([status,label,count])=>
 '<button type="button" data-action="tt-ot-status" data-status="'+status+'" aria-pressed="'+(opts.status===status)+'"'+(opts.status===status?' class="is-active"':'')+'>'+label+' <span>'+count+'</span></button>').join('')+'</div></div>'+
 '<div class="tt-ot-reference-row tt-ot-reference-labels"><span>Employee</span><button type="button" data-action="tt-ot-sort" aria-label="Sort by date">Date '+(opts.sort==='oldest'?'↑':'↓')+'</button><span>Reason</span><span>Requested</span><span title="Requested minus the 30-minute break for 4 hours or more">Final OT</span><span>Filed by</span><span>Approved / Rejected by</span><span>Status</span><span>Actions</span></div>'+
 m.statusRows.map(r=>row(r,access,m.search,expandedRequestIds,access.otContractActive===true)).join('')+
 '<div class="tt-ot-empty" data-tt-ot-empty'+(m.visible.length?' hidden':'')+'><span class="tt-ot-reference-empty-icon" aria-hidden="true">◷</span>'+
 (m.status==='Today'&&!m.search?'<strong>No overtime filed today</strong><p>Requests filed today appear here. Choose All to see every request.</p>':
  m.submitted+m.approved+m.rejected===0?(m.period.custom?'<strong>No overtime in this date range</strong><p>Overtime requests dated '+esc(m.period.label)+' will appear here.</p>':'<strong>No overtime this week</strong><p>Overtime requests for this week will appear here.</p>'):'<strong>No matching requests</strong><p>Try a different week, date range, search or status.</p>')+'</div>'+
 '<footer class="tt-ot-reference-footer"><span class="tt-ot-reference-workflow">'+(access.otContractActive===true?'Workflow verified':'Read-only workflow')+'</span><strong>'+m.visible.length+' of '+m.statusRows.length+' total</strong></footer></section>'+
 (modalOpen==='delete'?deleteConfirmDialog(projectTimeTrackerOtRows(requests).find(r=>r.id===form.requestId),form.kind,busy):
  modalOpen==='place'?placeRequestForm(projectTimeTrackerOtRows(requests).find(r=>r.id===form.requestId&&canPlaceHistoricalOvertime(r,access,now)),form,busy):
  modalOpen==='edit'?editRequestForm(projectTimeTrackerOtRows(requests).find(r=>r.id===form.requestId&&r.canEditRequest),form,busy):
  modalOpen==='manual'?manualRequestForm(form,access,now,busy,requests,selfName):modalOpen?requestForm(form,now,access.otContractActive===true,busy,access.durationOtContractActive===true,access.internSessions,requests,access.userId?'cloud:'+access.userId:'',selfName):'')+'</section>';
}
