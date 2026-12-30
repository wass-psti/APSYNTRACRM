import {renderManualAttendanceEditor} from './apps/TimeTracker/time-tracker-manual-attendance-ui.js';
import {formatTimeTrackerDurationMs} from './time-tracker-duration-format.js';
import {formatTimeTrackerClock,formatTimeTrackerShortDateTime,formatTimeTrackerDateTime} from './time-tracker-time-format.js';
/** Native signed TimeTracker Log. System Admin mutations use the dedicated signed RPC; other roles remain read-only. */
import {TT_LOCATIONS,creditedAttendanceMs,completedLogWorkDurationMs,manilaClockMinutes} from './time-tracker-policy.js';
import {expectedShift,shiftChangeInfo,timeTrackerArrival,timeTrackerLateMinutes,timeTrackerOtStartAt,timeTrackerShiftCreditStart} from './apps/TimeTracker/time-tracker-late-policy.js';
import {filterMyAttendancePeriod} from './time-tracker-native.js?v=cp-platform-auto-refresh-01b6-20261216-cp-tt-ot-performance-01a-cp-tt-clockout-confirm-01-20261217-cp-tt-field-location-01-log-leave-01-20261223-cp-tt-ot-snapshot-perf-01-20261225-cp-tt-ot-row-menu-01-20261229-cp-crm-db-query-01a-cp-tt-teams-source-04-dir-07';
import {manilaDay} from './time-tracker-overview.js';
import {TT_REGULAR_WORK_MINUTES} from './time-tracker-duration-overtime-policy.js';
import {mapFrame} from './time-tracker-map.js';
import {renderTimeTrackerAdminEditor,renderTimeTrackerAdminDeleteDialog,renderTimeTrackerManualClockOut,TT_ADMIN_RECORD_LIMIT} from './time-tracker-record-management.js';
import {ojtClosureLabel,projectOjtAttendanceMetadata,timeTrackerOjtArrival} from './apps/TimeTracker/time-tracker-ojt.js';
import {renderTimeTrackerOjtAdminEditor} from './apps/TimeTracker/time-tracker-ojt-admin-editor.js';
import {memberAvatarContent} from './member-avatars.js';
import {timeTrackerWorkNoteLabel,isTimeTrackerFieldLocation,TT_HOME_LOCATION} from './time-tracker-offsite-note.js';
import {timeTrackerLogLeaveRows,timeTrackerReportLeaveLabel} from './apps/TimeTracker/time-tracker-report-leave.js';
import {clockOutConfirmView} from './apps/TimeTracker/time-tracker-clockout-confirm.js';
import {timeTrackerHolidayTitle,withTimeTrackerHolidays} from './apps/TimeTracker/time-tracker-holidays.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const safeRows=rows=>Array.isArray(rows)?rows.filter(r=>r&&validTime(r.clockIn)):[];

/** Merge ordinary attendance with the role-appropriate signed OJT read.
 * OJT mutations require a separate signed admin RPC, never normal employee RPCs.
 */
export function timeTrackerLogRowsForSnapshot(snapshot){
 if(snapshot?.status!=='VERIFIED_READ')return [];
 const standard=withTimeTrackerHolidays(snapshot.sharedRead?.log?.rows||snapshot.log?.rows||snapshot.records||[],snapshot.holidays);
 const signed=['System Admin','IT Administrator'].includes(snapshot.access?.moduleRole)?
  snapshot.ojtAdminAttendance?.records:
  snapshot.sharedRead?.internAttendance||snapshot.ojtSharedAttendance;
 if(!Array.isArray(signed))return standard;
 const ojtRows=signed.filter(r=>r&&typeof r.id==='string'&&
  typeof r.internId==='string'&&typeof r.name==='string'&&validTime(r.clockIn)&&
  (r.clockOut===null||validTime(r.clockOut))).map(r=>Object.freeze({
   id:'ojt:'+r.id,ownerId:'ojt:'+r.internId,name:r.name,
   clockIn:r.clockIn,clockOut:r.clockOut,department:'OJT',
   clockOutBasis:r.clockOut?ojtClosureLabel(r.closureMethod):'',
   location:TT_LOCATIONS.includes(r.location)?r.location:'Unspecified',
   status:r.clockOut?'Completed':'Active',
   ...timeTrackerOjtArrival(r.clockIn,r.shiftPolicy),
   ...(r.shiftPolicy?{shiftPolicy:r.shiftPolicy}:{}),
   workNote:typeof r.workNote==='string'?r.workNote.slice(0,500):'',
   creditedMs:r.clockOut?(r.shiftPolicy?.creditedTotalMs??creditedAttendanceMs(r.clockIn,r.clockOut)):null,
   ...(r.clockOut&&Number.isSafeInteger(r.shiftPolicy?.creditedTotalMs)?{workDurationMs:r.shiftPolicy.creditedTotalMs}:{}),
   revision:Number.isSafeInteger(r.revision)&&r.revision>=1?r.revision:null,
   ...projectOjtAttendanceMetadata(r.attendanceMetadata||r),
   noteCorrectionAvailable:r.noteCorrectionAvailable===true||Number.isSafeInteger(r.attendanceMetadata?.revision),
   isOjt:true
  }));
 return [...standard,...withTimeTrackerHolidays(ojtRows,snapshot.holidays)];
}

/** CP-TT-FIELD-LOCATION-02: how a log's stored note is presented.
 *
 * One note field serves two purposes, decided by the record's work location:
 * an Offsite (Home) work plan, or the Specific Field Works Location an
 * employee named when clocking in for field work. Every surface that shows
 * the note — the legacy detail card, the React detail panel and modal, the
 * HR correction editors — reads this, so they cannot drift apart.
 *
 * `correctable` is true where the location is one that carries a note, which
 * is also where HR may add or change one on an existing record.
 */
export function timeTrackerLogNoteView(row){
 const field=isTimeTrackerFieldLocation(row?.location);
 const correctable=field||row?.location===TT_HOME_LOCATION;
 const text=typeof row?.workNote==='string'?row.workNote:'';
 return Object.freeze({
  field,correctable,text,
  // Shown where the note has its own card or section heading.
  label:field?timeTrackerWorkNoteLabel(row.location):'Offsite work note',
  // Shown inline, run into the surrounding text.
  inlineLabel:field?timeTrackerWorkNoteLabel(row.location):'Offsite Work Note',
  visible:(correctable||(row?.noteHistory?.length||0)>0)&&!!text
 });
}

/** CP-TT-LOG-LEAVE-01: what the Log DISPLAYS — attendance plus approved leave.
 *
 * Mutation, selection and detail lookups keep using
 * timeTrackerLogRowsForSnapshot, so a leave row can never be edited, deleted
 * or clocked out: it is a projection of a Leave Manager decision, not a record.
 */
export function timeTrackerLogRowsWithLeave(snapshot,leave=null){
 const rows=timeTrackerLogRowsForSnapshot(snapshot);
 if(!leave)return rows;
 return [...rows,...timeTrackerLogLeaveRows(leave,rows)];
}

/** Keep one open Log detail only while that signed record remains authorized.
 * Includes prefixed OJT sessions; never retains a stale or cross-role record.
 */
export function retainTimeTrackerLogDetailIds(snapshot,expandedIds=[]){
 const allowed=new Set(timeTrackerLogRowsForSnapshot(snapshot).map(row=>row.id));
 return (Array.isArray(expandedIds)?expandedIds:[])
  .filter(id=>typeof id==='string'&&allowed.has(id)).slice(-1);
}

const phtTime=value=>validTime(value)?formatTimeTrackerClock(value):'—';
/** CP-TT-CHANGE-SHIFT-02: the changed shift this session used, or null. */
const shiftChangeFor=row=>row&&!row.isOjt?shiftChangeInfo(row.ownerId,row.clockIn):null;
function shiftChangeBadge(row){
 const change=shiftChangeFor(row);
 if(!change)return '';
 const set=change.setAt?' · set at '+phtTime(change.setAt):'';
 return '<small class="tt-log-shift-note" title="'+esc('Shift change · starts '+phtTime(change.expectedAt)+set)+'">Shift change: '+esc(phtTime(change.expectedAt))+'</small>';
}
const phtDate=value=>new Intl.DateTimeFormat('en-PH',{
 timeZone:'Asia/Manila',weekday:'long',year:'numeric',month:'long',day:'numeric'
}).format(new Date(value));
const creditedHours=formatTimeTrackerDurationMs;
const choices=(id,values,selected)=>'<select id="'+id+'">'+
 values.map(([key,label])=>'<option value="'+esc(key)+'"'+
 (selected===key?' selected':'')+'>'+esc(label)+'</option>').join('')+
 '</select>';

export const TT_LOG_DEFAULT_FILTERS=Object.freeze({
 search:'',period:'all',status:'all',location:'all',department:'all',sort:'newest',employeeId:null,view:'all',start:'',end:'',date:''
});
// CP-TT-LOG-02: the application opens the Log on Today (fewer rows to fetch and
// draw); the renderer default stays All sessions for other callers.
export const TT_LOG_INITIAL_FILTERS=Object.freeze({...TT_LOG_DEFAULT_FILTERS,view:'today'});
const periods=[['all','Any date'],['today','Today'],['yesterday','Yesterday'],
 ['last7','Last 7 days'],['week','This week'],['lastweek','Last week'],['month','This month'],
 ['lastmonth','Last month'],['custom','Custom dates']];
// CP-TT-LOG-RANGE-01: every date choice resolves to an inclusive Philippine-day range.
const isDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const shiftDay=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
/** Start and end day (YYYY-MM-DD, Philippine time) of a quick pick; null for none. */
export function timeTrackerLogPresetRange(period,now=new Date()){
 const today=manilaDay(now);
 if(!isDay(today))return null;
 const weekStart=shiftDay(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7));
 const monthStart=today.slice(0,8)+'01';
 switch(period){
  case 'today':return {start:today,end:today};
  case 'yesterday':{const d=shiftDay(today,-1);return {start:d,end:d};}
  case 'last7':return {start:shiftDay(today,-6),end:today};
  case 'week':return {start:weekStart,end:today};
  case 'lastweek':return {start:shiftDay(weekStart,-7),end:shiftDay(weekStart,-1)};
  case 'month':return {start:monthStart,end:today};
  case 'lastmonth':{const end=shiftDay(monthStart,-1);return {start:end.slice(0,8)+'01',end};}
  default:return null;
 }
}
/** The range the Log filters by, and which choice it matches. */
export function timeTrackerLogRange(filters={},now=new Date()){
 const o={...TT_LOG_DEFAULT_FILTERS,...filters};
 let start=isDay(o.date)?o.date:isDay(o.start)?o.start:'';
 let end=isDay(o.date)?o.date:isDay(o.end)?o.end:'';
 if(!start&&!end){
  const preset=timeTrackerLogPresetRange(o.period,now);
  if(preset)({start,end}=preset);
 }
 if(start&&end&&start>end)[start,end]=[end,start];
 const match=start||end?periods.find(([id])=>{const r=timeTrackerLogPresetRange(id,now);return r&&r.start===start&&r.end===end;}):null;
 return Object.freeze({start,end,period:match?match[0]:start||end?'custom':'all'});
}
const statuses=[['all','All statuses'],['Active','Active'],
 ['Completed','Completed'],['Leave','On leave'],['Late','Late'],['Administrative closure','Administrative closure']];
const sortModes=[['newest','Newest first'],['oldest','Oldest first']];
const searchText=r=>[r.name,r.location,r.department,r.classification,r.status,
 manilaDay(r.clockIn),r.leave?'':phtTime(r.clockIn),
 r.leave?'leave '+(r.statusLabel||r.leave.type||''):'',
 r.manualEntry?'manual entry '+r.manualEntry.addedByName:'']
 .map(x=>String(x??'').toLocaleLowerCase()).join(' ');

const rangeDay=(day,withYear)=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',...(withYear?{year:'numeric'}:{})}).format(new Date(day+'T00:00:00Z'));
/** CP-TT-LOG-RANGE-02: what the Date Range button says for the current range. */
export function timeTrackerLogRangeLabel(range){
 if(!range||range.period==='all')return 'Date Range';
 const preset=periods.find(([id])=>id===range.period&&id!=='custom');
 if(preset)return preset[1];
 const {start,end}=range;
 if(start&&end)return start===end?rangeDay(start,true):
  rangeDay(start,start.slice(0,4)!==end.slice(0,4))+' – '+rangeDay(end,true);
 return start?'From '+rangeDay(start,true):'Until '+rangeDay(end,true);
}
const LOG_QUICK_PICKS=Object.freeze(periods.filter(([id])=>id!=='all'&&id!=='custom'));
export {LOG_QUICK_PICKS as TT_LOG_QUICK_PICKS};
/** CP-TT-LOG-RANGE-02: one Date Range button; From–To and quick picks open in its popover. */
function logRangeControls(range){
 const set=range.period!=='all';
 return '<details class="tt-log-range tt-log-range-popover'+(set?' is-set':'')+'">'+
  '<summary class="tt-log-range-trigger" aria-label="Date range, Philippine time: '+esc(timeTrackerLogRangeLabel(range))+'">'+icons.calendar+
   '<span class="tt-log-range-label">'+esc(timeTrackerLogRangeLabel(range))+'</span>'+icons.chevron+'</summary>'+
  '<div class="tt-log-range-panel" role="group" aria-label="Select date range, Philippine time">'+
   '<p class="tt-log-range-title">Select range</p>'+
   '<div class="tt-log-range-fields">'+
    '<label class="tt-log-range-field"><span>From</span><input type="date" id="tt-log-from" value="'+esc(range.start)+'"'+(range.end?' max="'+esc(range.end)+'"':'')+'></label>'+
    '<label class="tt-log-range-field"><span>To</span><input type="date" id="tt-log-to" value="'+esc(range.end)+'"'+(range.start?' min="'+esc(range.start)+'"':'')+'></label>'+
   '</div>'+
   '<div class="tt-log-range-picks" role="group" aria-label="Quick picks">'+LOG_QUICK_PICKS.map(([id,text])=>
    '<button type="button" class="tt-log-range-pick'+(range.period===id?' is-current':'')+'" aria-pressed="'+(range.period===id)+'" data-action="tt-log-period-pick" data-period="'+id+'">'+esc(text)+'</button>').join('')+'</div>'+
   (set?'<div class="tt-log-range-footer"><button type="button" class="tt-log-date-clear" data-action="tt-log-date-clear">Clear dates</button></div>':'')+
  '</div></details>';
}
export {periods as TT_LOG_PERIODS,statuses as TT_LOG_STATUSES,sortModes as TT_LOG_SORT_MODES,searchText as timeTrackerLogSearchText};

export function filterTimeTrackerLogRows(records=[],filters={},now=new Date()){
 const options={...TT_LOG_DEFAULT_FILTERS,...filters};
 const today=manilaDay(now);
 const range=timeTrackerLogRange(options,now);
 let result=safeRows(records).filter(r=>{
  const day=manilaDay(r.clockIn);
  return (!range.start||day>=range.start)&&(!range.end||day<=range.end);
 });
 const search=String(options.search??'').toLocaleLowerCase().trim().slice(0,120);
 result=result.filter(r=>
  (!options.employeeId||r.ownerId==='cloud:'+options.employeeId)&&
  (options.department==='all'||(r.department||'Unassigned')===options.department)&&
  (options.view==='all'||(options.view==='today'?manilaDay(r.clockIn)===today:r.status===options.view))&&
  (options.location==='all'||r.location===options.location)&&
  (options.status==='all'||(options.status==='Late'?
   r.classification==='Late':
   options.status==='Administrative closure'?
   r.classification==='Administrative closure':r.status===options.status))&&
  (!search||searchText(r).includes(search)));
 return [...result].sort((a,b)=>options.sort==='oldest'?
  Date.parse(a.clockIn)-Date.parse(b.clockIn):
  Date.parse(b.clockIn)-Date.parse(a.clockIn));
}

export function timeTrackerLogSummary(rows=[],now=new Date()){
 const eligible=safeRows(rows);
 const dateKey=manilaDay(now);
 const currentCount=eligible.filter(r=>manilaDay(r.clockIn)===dateKey).length;
 return Object.freeze({
 sessions:eligible.length,
 people:new Set(eligible.map(r=>r.ownerId||r.name||'Signed member')).size,
 today:currentCount,
 historical:eligible.length-currentCount,
 completed:eligible.filter(r=>r.status==='Completed').length,
 active:eligible.filter(r=>r.status==='Active').length,
 late:eligible.filter(r=>r.classification==='Late').length,
 leave:eligible.filter(r=>r.leave).length,
 // An approved paid leave day is counted hours even though nobody clocked in.
 creditedMs:eligible.reduce((total,r)=>total+(
  (r.status==='Completed'||r.leave)&&Number.isFinite(r.creditedMs)&&r.creditedMs>=0?
   r.creditedMs:0),0)
 });
}


const dateTime=value=>validTime(value)?formatTimeTrackerShortDateTime(value):'—';
// Corrections are judged to the second, so they are never abbreviated.
const exactDateTime=value=>validTime(value)?formatTimeTrackerDateTime(value,{seconds:true}):'—';
const durationLabel=formatTimeTrackerDurationMs;
const ratio=(num,total)=>total?Math.round(100*num/total):0;
const widthBucket=percent=>'tt-log-width-'+Math.max(0,Math.min(100,
 Math.round(percent/5)*5));
const openDuration=(row,now)=>row.status==='Active'?
 Math.max(0,Date.parse(now)-Date.parse(row.clockIn)):0;
const auditPill=(label,value,tone='neutral')=>
 '<div class="tt-log-audit-pill tt-log-audit-'+tone+'"><strong>'+esc(value)+
 '</strong><span>'+esc(label)+'</span></div>';
const locationsPalette=[
 ['Office-Base Duty','office'],['Offsite (Home)','offsite'],
 ['Local Field Works','local'],['Out of Town Assignment','outtown'],
 ['International Field Assignments','international']
];
export function timeTrackerLogLocationDistribution(rows){
 const total=rows.length;
 const buckets=locationsPalette.map(([location,color])=>({
  location,color,count:rows.filter(r=>r.location===location).length
 }));
 const unknown=rows.filter(r=>!TT_LOCATIONS.includes(r.location)).length;
 if(unknown)buckets.push({location:'Unspecified',color:'other',count:unknown});
 return {total,buckets};
}
function locationDistribution(rows){
 const {total,buckets}=timeTrackerLogLocationDistribution(rows);
 return '<section class="tt-log-location-panel" aria-label="Location distribution">'+
  '<div class="tt-log-section-heading"><h4>⌖ &nbsp; LOCATION DISTRIBUTION</h4>'+
   '<span>'+total+' sessions across '+buckets.filter(x=>x.count>0).length+
   ' location'+(buckets.filter(x=>x.count>0).length===1?'':'s')+'</span></div>'+
  '<div class="tt-log-location-track" role="img" aria-label="Attendance session location distribution">'+
   (total?buckets.filter(x=>x.count).map(x=>
    '<span class="tt-log-segment tt-log-segment-'+x.color+' '+
     widthBucket(100*x.count/total)+'" title="'+esc(x.location)+
     ': '+x.count+' session(s)">'+
     (ratio(x.count,total)>=12?x.count+' ('+ratio(x.count,total)+'%)':'')+
    '</span>').join(''):'<span class="tt-log-no-location">No signed sessions in this selection</span>')+
  '</div>'+
  '<div class="tt-log-location-legend">'+buckets.filter(x=>x.count).map(x=>
   '<span><i class="tt-log-dot tt-log-dot-'+x.color+'"></i>'+esc(x.location)+
   ' <strong>'+x.count+'</strong></span>').join('')+'</div></section>';
}
export function timeTrackerLogDailyOperations(rows,now){
 const today=manilaDay(now);
 const todays=rows.filter(r=>manilaDay(r.clockIn)===today);
 const before=todays.filter(r=>r.classification==='On time').length;
 const late=todays.filter(r=>r.classification==='Late').length;
 const active=todays.filter(r=>r.status==='Active').length;
 const stagnant=todays.filter(r=>r.status==='Active'&&openDuration(r,now)>=14*3600000).length;
 const total=todays.length;
 const items=[
  ['✓','Before 8 AM',before,ratio(before,total),'green'],
  ['◷','Late Today',late,ratio(late,total),'orange'],
  ['⌁','Still Working',active,ratio(active,total),'green'],
  ['△','No Time-Out','—',null,'orange'],
  ['✎','Manual Edits','—',null,'neutral'],
  ['⚡','Stagnant (14h+)',stagnant,ratio(stagnant,total),'red']
 ];
 return {total,items};
}
function dailyOperations(rows,now){
 const {total,items}=timeTrackerLogDailyOperations(rows,now);
 return '<section class="tt-log-operations" aria-label="Today daily operations">'+
  '<div class="tt-log-section-heading"><h4>DAILY OPERATIONS</h4>'+
   '<span>'+total+' authorized clock-in'+(total===1?'':'s')+
   ' today · Philippine Time</span></div>'+
  '<div class="tt-log-operation-grid">'+items.map(([symbol,label,value,rate,color])=>
   '<article class="tt-log-operation tt-log-operation-'+color+'">'+
   '<div><span aria-hidden="true">'+symbol+'</span>'+
   '<small>'+(rate===null?'Not verified':rate+'%')+'</small></div>'+
   '<strong>'+value+'</strong><span>'+esc(label)+'</span>'+
   '<div class="tt-log-operation-meter"><i class="'+
    widthBucket(rate===null?0:rate)+'"></i></div></article>').join('')+
  '</div></section>';
}
export function timeTrackerLogShiftProgress(rows,now){
 const today=manilaDay(now);
 const todays=rows.filter(r=>manilaDay(r.clockIn)===today);
 const active=todays.filter(r=>r.status==='Active').length;
 const complete=todays.filter(r=>r.status==='Completed').length;
 const office=todays.filter(r=>r.location==='Office-Base Duty').length;
 const late=todays.filter(r=>r.classification==='Late').length;
 const credits=todays.reduce((sum,r)=>sum+(Number.isFinite(r.creditedMs)?
  r.creditedMs:0),0);
 const cards=[
  ['TOTAL',todays.length],['ACTIVE',active],['ON-SITE',office],
  ['LATE',late],['CREDITED HRS',durationLabel(credits)],['DONE',complete]
 ];
 return {cards,complete,total:todays.length};
}
function shiftProgress(rows,now){
 const {cards,complete,total}=timeTrackerLogShiftProgress(rows,now);
 return '<div class="tt-log-shift-strip" aria-label="Today shift progress">'+
  '<div class="tt-log-shift-cards">'+cards.map(([label,value])=>
   '<div><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></div>').join('')+'</div>'+
  '<div class="tt-log-progress"><span>SHIFT PROGRESS</span>'+
   '<progress value="'+complete+'" max="'+Math.max(1,total)+
   '" aria-label="Completed sessions among today clock-ins"></progress>'+
   '<strong>'+complete+' / '+total+'</strong></div></div>';
}
export function timeTrackerLogDetailModel(row,now,{gpsEligible=false,gpsData=null}={}){
 const start=Date.parse(row.clockIn),end=Date.parse(row.clockOut||now);
 const elapsed=Math.max(0,end-start);
 const active=row.status==='Active';
 const duration=active?'Current elapsed': 'Elapsed';
 const credit=Number.isFinite(row.creditedMs)?
  durationLabel(row.creditedMs):'Not finalized';
 const eventLabel=active?'Clock-out not yet recorded':
  row.clockOut?'Clock-out timestamp recorded':'Clock-out evidence unavailable';
 // Exact fixes originate ONLY from the server-authorized, identity-checked
 // timetracker_gps_snapshot RPC. The broad attendance Log never supplies GPS.
 const events=gpsEligible&&Array.isArray(gpsData?.events)?
  gpsData.events.filter(p=>p.recordId===row.id&&
   row.ownerId==='cloud:'+p.userId&&['in','out'].includes(p.kind)&&
   Array.isArray(gpsData.ranges)&&gpsData.ranges.some(range=>
    manilaDay(p.timestamp)>=range.from&&manilaDay(p.timestamp)<=range.to)):[];
 const days=[manilaDay(row.clockIn),...(row.clockOut?[manilaDay(row.clockOut)]:[]),
  ...(row.clockOutConfirm?.confirmedAt?[manilaDay(row.clockOutConfirm.confirmedAt)]:[])];
 const covered=Boolean(gpsEligible&&gpsData?.ranges?.some(r=>
  days.every(d=>d>=r.from&&d<=r.to)));
 const available=events.length>0;
 const gpsStatus=available?'Recorded':covered&&!gpsData?.truncated?
  'Not recorded':'Not loaded';
 return {elapsed,active,duration,credit,eventLabel,events,covered,available,gpsStatus};
}
function safeSessionDetails(row,now,{gpsEligible=false,gpsData=null,gpsBusy=false,gpsError='',gpsErrorRecordId='',mapEnabled=false,mapTheme='map',adminEligible=false,adminFullAccess=false,adminCanCreate=false,adminBusy=false,modal=false,otDays=null}={}){
 const {elapsed,active,duration,credit,eventLabel,events,covered,available,gpsStatus}=timeTrackerLogDetailModel(row,now,{gpsEligible,gpsData});
 const locationEvidence=gpsEligible?
  (available?
   '<div class="tt-log-gps-evidence" aria-label="Signed attendance GPS fixes">'+
   events.map(p=>'<div class="tt-log-gps-fix"><strong>'+
    (p.kind==='in'?'Clock In':'Clock Out')+' · '+esc(dateTime(p.timestamp))+'</strong>'+
    '<code>'+p.latitude.toFixed(6)+', '+p.longitude.toFixed(6)+'</code>'+
    '<span>±'+Math.round(p.accuracyM)+' m · '+esc(p.source)+'</span>'+
    '<a target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" '+
    'title="Opens external OpenStreetMap and shares the selected point only after you click" '+
    'href="https://www.openstreetmap.org/?mlat='+p.latitude+'&mlon='+p.longitude+
    '#map=17/'+p.latitude+'/'+p.longitude+'">Open point on map</a></div>').join('')+
   '</div>':
   '<span>'+esc(gpsBusy?'Loading signed GPS evidence…':
    covered&&!gpsData?.truncated?'No captured GPS fix is available for this record.':
    'Exact GPS details are available through the privileged signed evidence endpoint.')+'</span>')+
  '<button type="button" class="tt-log-evidence-load" data-action="tt-log-gps-load" '+
   'data-record-id="'+esc(row.id)+'"'+(gpsBusy?' disabled':'')+
   '>'+esc(available?'Refresh GPS evidence':'Load recorded GPS')+'</button>'+
  (gpsError&&(!gpsErrorRecordId||gpsErrorRecordId===row.id)?
   '<p class="tt-log-gps-error" role="alert">'+esc(gpsError)+'</p>':''):
  '<span>Exact coordinates are restricted to bootstrap administrators and assigned TimeTracker Supervisors.</span>';

 const mapMarkup=(gpsEligible&&available?
     '<div class="tt-log-map-modes" role="group" aria-label="Street map style">'+
      '<button type="button" data-action="tt-map-style" data-theme="map" aria-pressed="'+(mapTheme!=='dark')+
      '" class="'+(mapTheme!=='dark'?'is-active':'')+'">Street</button>'+
      '<button type="button" data-action="tt-map-style" data-theme="dark" aria-pressed="'+(mapTheme==='dark')+
      '" class="'+(mapTheme==='dark'?'is-active':'')+'">Dark</button></div>':'')+
    (gpsEligible?mapFrame({hasPoints:available,enabled:mapEnabled,scope:'log'}):
     '<div class="tt-map-empty">Precise GPS maps require a privileged signed session.</div>')+
    (available?'<p class="tt-map-note">Green: Clock In · Orange: Clock Out. Connecting lines show straight-line distance, not a tracked route.</p>':'');
 const adminActions=(adminEligible?'<div class="tt-log-admin-row-actions"><span>'+
    (adminFullAccess?'System Admin record management':adminCanCreate?'HR attendance correction':'Authorized time correction')+'</span>'+
   '<button type="button" data-action="tt-log-admin-correct-time" data-record-id="'+esc(row.id)+'"'+(adminBusy?' disabled':'')+'>'+(adminCanCreate&&!adminFullAccess?'Correct log':'Correct time')+'</button>'+
   ((adminFullAccess||adminCanCreate)&&active?'<button type="button" data-action="tt-log-admin-manual-clock-out" data-record-id="'+esc(row.id)+'"'+(adminBusy?' disabled':'')+'>Manual clock-out</button>':'')+
   (adminFullAccess?'<button type="button" data-action="tt-log-admin-edit" data-record-id="'+esc(row.id)+'"'+(adminBusy?' disabled':'')+'>Edit log</button>':'')+
   (adminFullAccess?'<button type="button" class="tt-log-admin-delete" data-action="tt-log-admin-delete" data-record-id="'+esc(row.id)+'"'+(adminBusy?' disabled':'')+'>Delete log</button>':'')+'</div>':'');
 // CP-TT-FIELD-LOCATION-02: an Offsite (Home) work plan or a field work place.
 // Both detail layouts below show it, so it is read once for the whole renderer.
 const noteView=timeTrackerLogNoteView(row);
 if(modal){
  const field=(label,value,tone='')=>'<div class="tt-record-field"><small>'+esc(label)+'</small><span class="'+tone+'">'+esc(value)+'</span></div>';
  const evidence=(label,value,tone='neutral')=>'<div class="tt-record-evidence-row"><span>'+esc(label)+'</span><strong class="tt-record-tone-'+tone+'">'+esc(value)+'</strong></div>';
  const location=row.location||'Unspecified';
  const arrival=row.classification||'Unknown';
  const status=row.status||'Unknown';
  // CP-TT-LOG-02: two independent columns so cards stack without gaps; the
  // offsite work note sits directly under the shift summary.
  // CP-TT-FIELD-LOCATION-01: the same stored note is an offsite work plan or
  // the specific place of field work, depending on the record's location.
  const noteLabel=noteView.label;
  const noteCorrectable=noteView.correctable;
  const note=noteView.visible?
   '<section class="tt-record-card tt-record-note-card"><h4>'+esc(noteLabel)+'</h4><p class="tt-record-note-text">'+esc(noteView.text)+'</p>'+
   (row.isOjt&&noteCorrectable&&row.noteCorrectionAvailable&&adminCanCreate&&!row.isReadOnly?'<button type="button" data-action="tt-ojt-note-correct" data-record-id="'+esc(row.id)+'"'+(adminBusy?' disabled':'')+'>Correct '+esc(noteLabel.toLowerCase())+'</button>':'')+'</section>':'';
  const hoursCard=row.isOjt&&!row.shiftPolicy?'':logHoursCard(row,otDays);
  const otCard=logOvertimeCard(otDayFor(row,otDays),row.isOjt);
  return '<div class="tt-record-grid tt-record-columns">'+
   '<div class="tt-record-column tt-record-column-main">'+
   '<section class="tt-record-card tt-record-shift"><div class="tt-record-card-head"><h4>Shift</h4><span>'+esc(validTime(row.clockIn)?logRowDate(row.clockIn):'—')+'</span></div>'+
    '<div class="tt-record-timeline"><div><small>Clock in</small><strong>'+esc(phtTime(row.clockIn))+'</strong></div>'+
    '<div class="tt-record-track" aria-hidden="true"></div><div><small>Clock out</small><strong>'+esc(active?'Active':phtTime(row.clockOut))+'</strong></div></div>'+
    '<div class="tt-record-metrics"><div><small>'+esc(duration)+'</small><strong>'+esc(durationLabel(elapsed))+'</strong></div>'+
    '<div class="tt-record-credit"><small>Credited hours</small><strong>'+esc(credit)+'</strong></div></div></section>'+
   holidayCard(row)+clockOutConfirmCard(row)+hoursCard+otCard+note+manualEntryCard(row.manualEntry)+logActivityCard(row,otDayFor(row,otDays))+
   '<section class="tt-record-card tt-record-details"><h4>Details</h4><div class="tt-record-fields">'+
    field('Department',row.department||'Unassigned')+field('Location',location)+
    field('Shift',(change=>change?'Shift change · starts '+phtTime(change.expectedAt)+(change.setAt?' (set at '+phtTime(change.setAt)+')':''):'Regular')(shiftChangeFor(row)),
     shiftChangeFor(row)?'tt-record-tone-accent':'')+
    field('Arrival',arrival,arrival==='Late'?'tt-record-tone-amber':arrival==='On time'?'tt-record-tone-green':'')+
    field('Status',status,status==='Completed'?'tt-record-tone-green':active?'tt-record-tone-accent':'')+
    field('Clock-out basis',row.clockOutBasis||'Not recorded')+'</div></section>'+
   '</div><div class="tt-record-column tt-record-column-side">'+
   '<section class="tt-record-card tt-record-location'+(gpsEligible?' tt-record-location-privileged':'')+'"><h4>Location</h4>'+
    (gpsEligible&&available?'<div class="tt-record-map">'+mapMarkup+'</div>':
     '<div class="tt-record-map-placeholder" role="img" aria-label="Map unavailable">'+logIcon('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>')+'Map unavailable</div>')+
    '<div class="tt-record-location-summary"><span>'+esc(location)+'</span><small>'+esc('GPS '+gpsStatus.toLowerCase())+'</small></div>'+
    '<div class="tt-record-location-access">'+locationEvidence+'</div></section>'+
   '<section class="tt-record-card tt-record-evidence"><div class="tt-record-card-head"><h4>Evidence</h4><span class="tt-record-chip tt-record-chip-amber">Not independently verified</span></div>'+
    '<div class="tt-record-evidence-list">'+evidence('GPS',gpsStatus,available?'green':'neutral')+evidence('Timing','Recorded','green')+
    evidence('Edits',row.timeHistory?.length?(row.timeHistory.length===1?'1 time correction':row.timeHistory.length+' time corrections'):'None recorded',
     row.timeHistory?.length?'amber':'neutral')+evidence('Device','Unavailable')+evidence('Audit score','N/A')+'</div>'+
    '<p class="tt-record-disclaimer">Read-only view. '+esc(noteLabel)+' changes and time corrections are listed under Activity, each with who made it and why.</p></section>'+
   '</div>'+
   (adminActions?'<div class="tt-record-admin">'+adminActions+'</div>':'')+
   '</div>';
 }
 return '<div class="tt-log-expanded">'+
  '<div class="tt-log-evidence-title"><strong>AUDIT DETAILS</strong>'+
   '<span class="tt-log-evidence-unverified">Evidence not independently verified</span></div>'+
  '<div class="tt-log-audit-grid">'+
   auditPill('GPS',gpsStatus,available?'green':'neutral')+
   auditPill('Timing','Recorded','green')+
   auditPill('Edits','Not verified','neutral')+
   auditPill('Device','Unavailable','neutral')+
   auditPill('Audit score','N/A','neutral')+
  '</div>'+
  '<section class="tt-log-shift-card"><div class="tt-log-detail-title">'+
   '<h6>SHIFT SUMMARY</h6><span>'+esc(manilaDay(row.clockIn))+'</span></div>'+
   '<div class="tt-log-shift-timeline"><div><small>IN</small><strong>'+
    esc(phtTime(row.clockIn))+'</strong></div>'+
    '<div class="tt-log-time-track"><i></i></div>'+
    '<div><small>'+duration.toUpperCase()+'</small><strong>'+
     esc(durationLabel(elapsed))+'</strong></div>'+
    '<div><small>OUT</small><strong>'+esc(active?'Active':phtTime(row.clockOut))+
    '</strong></div></div>'+
   '<p>Credited hours: '+esc(credit)+'</p></section>'+
  '<section class="tt-log-evidence-info"><strong>RECORDED SESSION</strong>'+
   '<p>'+esc(eventLabel)+'. Historical event modifications and independent audit verification are not available in this read-only projection.</p>'+
   '<div class="tt-log-detail-fields">'+
    '<span><small>Employee</small>'+esc(row.name||'Signed member')+'</span>'+
    '<span><small>Clock In</small>'+esc(dateTime(row.clockIn))+'</span>'+
    '<span><small>Clock Out</small>'+esc(dateTime(row.clockOut))+'</span>'+
    '<span><small>Clock-out Basis</small>'+esc(row.clockOutBasis||'Not recorded')+'</span>'+
    (clockOutConfirmView(row)?'<span><small>Actual Clock Out</small>'+esc(clockOutConfirmView(row).value)+'</span>':'')+
    '<span><small>Department</small>'+esc(row.department||'Unassigned')+'</span>'+
    '<span><small>Location</small>'+esc(row.location||'Unspecified')+'</span>'+
    '<span><small>Arrival</small>'+esc(row.classification||'Unknown')+'</span></div>'+
    (noteView.correctable&&noteView.text?
     '<p class="tt-log-offsite-note"><strong>'+esc(noteView.inlineLabel)+'</strong> '+esc(noteView.text)+'</p>':'')+
    (row.manualEntry?'<p class="tt-log-manual-note" data-tt-manual-entry><strong>Manual entry</strong> '+
     esc(manualEntryBy(row.manualEntry))+' · Reason: '+esc(row.manualEntry.reason||'Not recorded')+'</p>':'')+
    '</section>'+
  '<div class="tt-log-evidence-title"><strong>DEVICE &amp; LOCATION</strong></div>'+
  '<div class="tt-log-location-evidence"><div>'+
   '<h6>LOCATION EVIDENCE</h6><p>'+esc(row.location||'Unspecified')+'</p>'+
   locationEvidence+
   '</div><div class="tt-log-street-map">'+
    mapMarkup+
   '</div></div>'+
  adminActions+
  '</div>';
}
/** One authorized attendance detail at a time. Reuse the existing dialog shell and
 * the same signed, GPS-redacted details projection as the previous inline view.
 */
function renderTimeTrackerLogDetailDialog({row,now,gpsEligible=false,gpsData=null,
 gpsBusy=false,gpsError='',gpsErrorRecordId='',mapEnabled=false,mapTheme='map',
 adminEligible=false,adminFullAccess=false,adminCanCreate=false,ojtAdminEligible=adminEligible,adminBusy=false,selectedIds=[],otDays=null}={}){
 if(!row)return '';
 const details=safeSessionDetails(row,now,{gpsEligible:!row.isOjt&&gpsEligible,
  gpsData:row.isOjt?null:gpsData,gpsBusy,gpsError,gpsErrorRecordId,
  mapEnabled:!row.isOjt&&mapEnabled,mapTheme,
  adminEligible:row.isOjt?ojtAdminEligible:adminEligible,
  adminFullAccess,adminCanCreate,adminBusy,modal:true,otDays});
 const status=row.status||'Unknown';
 const arrival=row.classification||'Unknown';
 const chip=(value,tone)=>'<span class="tt-record-chip tt-record-chip-'+tone+'">'+esc(value)+'</span>';
 return '<div class="tt-log-details-backdrop" data-tt-log-detail-backdrop>'+
  '<section class="tt-log-details-dialog" data-tt-log-detail-dialog data-record-id="'+esc(row.id)+'" role="dialog" aria-modal="true" aria-labelledby="tt-log-modal-title" tabindex="-1">'+
   '<div class="tt-record-grip" aria-hidden="true"></div><header class="tt-record-header">'+
    '<span class="tt-record-avatar" aria-hidden="true">'+memberAvatarContent(logInitials(row.name),row.ownerId)+'</span>'+
    '<div class="tt-record-heading"><span class="tt-record-eyebrow">'+(row.isOjt?'SIGNED OJT ATTENDANCE':'SIGNED ATTENDANCE RECORD')+'</span>'+
    '<h3 id="tt-log-modal-title">'+esc(row.name||'Attendance details')+'</h3></div>'+
    '<button type="button" class="tt-record-close" data-action="tt-log-detail-close" aria-label="Close attendance details">'+logIcon('<path d="M6 6l12 12M18 6L6 18"/>')+'</button>'+
    '<div class="tt-record-chips">'+chip(status,status==='Completed'?'green':status==='Active'?'accent':'neutral')+
    chip(arrival==='Late'?'Late arrival':arrival,arrival==='Late'?'amber':arrival==='On time'?'green':'neutral')+
    chip(row.location||'Unspecified','neutral')+(row.manualEntry?chip('Manual entry','accent'):'')+
    (row.timeHistory?.length?chip(row.timeHistory.length===1?'Time edited':'Time edited ('+row.timeHistory.length+')','amber'):'')+'</div></header>'+
   '<div class="tt-record-body">'+details+'</div>'+
   '<footer class="tt-record-footer"><span class="tt-record-footnote">'+(row.isOjt?'Shared-login OJT attendance · Admin corrections are audited':'Signed attendance details')+'</span>'+
    // Viewing never selects; selection is the row checkbox only (CP-TT-LOG-02).
    '<div><button type="button" class="primary" data-action="tt-log-detail-close">Close details</button></div></footer>'+
  '</section></div>';
}
/** Attribution for a log added on an employee's behalf (CP-TT-MANUAL-ENTRY-01). */
const manualEntryBy=entry=>'Added by '+entry.addedByName+(entry.addedByRole?' ('+entry.addedByRole+')':'');
const manualEntryBadge=entry=>entry?'<span class="tt-log-manual-badge" title="'+esc('Manual entry · '+manualEntryBy(entry)+
 (entry.reason?' · '+entry.reason:''))+'">Manual · '+esc(entry.addedByName)+'</span>':'';
const manualEntryCard=entry=>entry?'<section class="tt-record-card tt-record-manual-card" data-tt-manual-entry>'+
 '<div class="tt-record-card-head"><h4>Manual attendance entry</h4><span class="tt-record-chip tt-record-chip-accent">Manual entry</span></div>'+
 '<p class="tt-record-manual-by"><strong>'+esc(manualEntryBy(entry))+'</strong>'+
 (entry.addedAt?'<small> · '+esc(dateTime(entry.addedAt))+'</small>':'')+'</p>'+
 '<div class="tt-record-manual-reason"><small>Reason</small><p>'+esc(entry.reason||'No reason was recorded for this entry.')+'</p></div>'+
 '</section>':'';
/** CP-TT-HOLIDAYS-01: the holiday a log falls on. Indicator only; hours are unchanged. */
// CP-TT-LOG-HOLIDAY-COL-01: shown in its own Holiday column, after Status, not under Clock In.
const holidayCell=row=>'<span class="tt-log-row-holiday"'+(row.holiday?' title="'+esc(timeTrackerHolidayTitle(row.holiday))+'">'+
 '<span class="tt-log-manual-badge tt-log-holiday tt-log-holiday-'+esc(row.holiday.tone)+'">'+esc(row.holiday.short)+'</span>'+
 '<small class="tt-log-holiday-name">'+esc(row.holiday.name)+'</small>':'>')+'</span>';
const holidayCard=row=>{
 const h=row.holiday;
 return h?'<section class="tt-record-card" data-tt-holiday><div class="tt-record-card-head"><h4>Holiday</h4>'+
  '<span class="tt-record-chip tt-record-chip-'+(h.tone==='regular'?'red':h.tone==='special'?'amber':'neutral')+'">'+esc(h.label)+'</span></div>'+
  '<p class="tt-record-manual-by"><strong>'+esc(h.name)+'</strong></p><p class="tt-record-disclaimer">'+esc(h.local?'Local holiday · '+h.basis:'National holiday')+
  '. Shown for HR records; hours and pay are not changed here.</p></section>':'';
};
/** CP-TT-CLOCKOUT-CONFIRM-01: when the employee really clocked out after an automatic closure. */
const clockOutConfirmBadge=row=>{
 const v=clockOutConfirmView(row);
 return v?.badge?'<span class="tt-log-manual-badge tt-log-clockout-'+v.tone+'" title="'+esc(v.value+' · '+v.note)+'">'+esc(v.badge)+'</span>':'';
};
const clockOutConfirmCard=row=>{
 const v=clockOutConfirmView(row);
 return v?'<section class="tt-record-card" data-tt-clockout-confirm><div class="tt-record-card-head"><h4>Actual clock-out</h4>'+
  '<span class="tt-record-chip tt-record-chip-'+v.tone+'">'+(v.confirmed?v.laterDay?'Clocked out later':'Clocked out':'Waiting for employee')+'</span></div>'+
  '<p class="tt-record-manual-by"><strong>'+esc(v.value)+'</strong></p><p class="tt-record-disclaimer">'+esc(v.note)+'</p></section>':'';
};
/** CP-TT-LOG-03: regular, OT and total hours, and when OT starts. */
const logHoursCard=(row,otDays)=>{
 const h=timeTrackerLogHours(row,otDays);
 if(h.totalMs===null&&h.shiftStartAt===null)return '';
 const cell=(label,value,cls='')=>'<div class="'+cls+'"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';
 return '<section class="tt-record-card tt-record-hours" data-tt-log-hours><div class="tt-record-card-head"><h4>Hours</h4>'+
  (h.otStartAt!==null?'<span>'+esc(otStartNote(h.otStartAt))+'</span>':'')+'</div>'+
  '<div class="tt-record-hours-grid">'+cell('Regular',hoursText(h.regularMs))+
  cell('OT',hoursText(h.overtimeMs),h.overtimeMs>0?'has-ot':'')+cell('Total',hoursText(h.totalMs),'is-total')+'</div></section>';
};
const otLine=(item,status,ojt=false)=>'<li><strong>'+esc(durationLabel(item.paidMinutes*60000))+(ojt?' paid entitlement':' final')+'</strong>'+
 '<span> · '+esc(durationLabel(item.requestedMinutes*60000))+' requested</span>'+
 (status==='approved'&&item.reviewerName?'<small> · approved by '+esc(item.reviewerName)+(item.decidedAt?' · '+esc(dateTime(item.decidedAt)):'')+'</small>':'')+'</li>';
/** CP-TT-LOG-03: OT filed for this employee and date (pending / approved). */
const logOvertimeCard=(day,ojt=false)=>{
 if(!day||(!day.approved.length&&!day.pending.length))return '';
 const chip=day.approved.length?'<span class="tt-record-chip tt-record-chip-green">Approved OT</span>':
  '<span class="tt-record-chip tt-record-chip-amber">OT pending approval</span>';
 return '<section class="tt-record-card tt-record-ot" data-tt-log-ot><div class="tt-record-card-head"><h4>Overtime for this date</h4>'+chip+'</div>'+
  (day.approved.length?'<ul class="tt-record-ot-list is-approved">'+day.approved.map(i=>otLine(i,'approved',ojt)).join('')+'</ul>':'')+
  (day.pending.length?'<p class="tt-record-ot-label">Pending approval</p><ul class="tt-record-ot-list is-pending">'+day.pending.map(i=>otLine(i,'pending',ojt)).join('')+'</ul>':'')+
  '<p class="tt-record-ot-policy">'+esc(ojt?'Approved paid entitlement is not necessarily actual OT worked. See finalized OT in Hours.':TT_LOG_OT_POLICY_NOTE)+'</p></section>';
};
/** CP-TT-LOG-03: who did what to this log, oldest first. Visible to every account. */
export function timeTrackerLogActivity(row,day=null){
 const items=[];
 if(!row)return items;
 const add=(at,title,detail='')=>items.push({at:validTime(at)?at:null,title,detail});
 if(row.manualEntry)add(row.manualEntry.addedAt||row.clockIn,'Added manually · '+manualEntryBy(row.manualEntry),
  row.manualEntry.reason?'Reason: '+row.manualEntry.reason:'');
 else add(row.clockIn,'Clocked in by '+(row.name||'the employee'),row.location?'Location: '+locationLabel(row.location):'');
 if(validTime(row.clockOut)){
  const method=row.clockOutMethod;
  add(row.clockOut,method==='automatic'?(row.overtimeMinutes>0?'Clocked out automatically after approved overtime':'Clocked out automatically at the end of the shift'):
   method==='admin_entered_actual'?'Clock-out entered by an administrator':
   method==='standard_nine_credited_hours'?'Clock-out set to the standard shift end':
   row.manualEntry?'Clock-out recorded with the manual entry':'Clocked out by '+(row.name||'the employee'));
 }
 if(row.clockOutConfirm?.confirmedAt)add(row.clockOutConfirm.confirmedAt,'Clocked out by '+(row.name||'the employee'),
  clockOutConfirmView(row)?.note||'');
 for(const h of row.noteHistory||[])
  add(h.changedAt,(h.note?'Offsite note changed':'Offsite note removed')+' · '+h.changedByName+(h.changedByRole?' ('+h.changedByRole+')':''),
   (h.previous?'From “'+h.previous+'”':'No previous note')+(h.note?' to “'+h.note+'”':''));
 // CP-TT-LOG-EDIT-01: a corrected time is an administrative act, not the
 // employee's own clock-in, and the log has to say so.
 for(const h of row.timeHistory||[]){
  const label=h.field==='clockIn'?'Clock-in time':'Clock-out time';
  const moved=!h.previous?label+' set':!h.next?label+' cleared':label+' corrected';
  add(h.changedAt,moved+' · '+h.changedByName+(h.changedByRole?' ('+h.changedByRole+')':''),
   (h.previous&&h.next?'From '+exactDateTime(h.previous)+' to '+exactDateTime(h.next):
    h.next?'Set to '+exactDateTime(h.next):'Previously '+exactDateTime(h.previous))+
   (h.reason?' · Reason: '+h.reason:' · No reason given'));
 }
 for(const item of day?.approved||[])
  if(item.decidedAt)add(item.decidedAt,'Overtime approved'+(item.reviewerName?' by '+item.reviewerName:''),
   durationLabel(item.paidMinutes*60000)+' final · '+durationLabel(item.requestedMinutes*60000)+' requested');
 items.sort((a,b)=>(a.at?Date.parse(a.at):0)-(b.at?Date.parse(b.at):0));
 return items;
}
export const TT_LOG_ACTIVITY_NOTE='Only HR and System Admin can change the offsite note or correct a recorded time. Every change is listed here, with who made it and the reason they gave.';
export const TT_LOG_OT_POLICY_NOTE='Requests of 4 hours or more are paid 30 minutes less (break). Only final OT is added to the log.';
const logActivityCard=(row,day)=>{
 const items=timeTrackerLogActivity(row,day);
 return '<section class="tt-record-card tt-record-activity" data-tt-log-activity><h4>Activity</h4><ol class="tt-record-activity-list">'+
  items.map(i=>'<li><span class="tt-record-activity-time">'+esc(i.at?dateTime(i.at):'—')+'</span><strong>'+esc(i.title)+'</strong>'+
   (i.detail?'<small>'+esc(i.detail)+'</small>':'')+'</li>').join('')+'</ol>'+
  '<p class="tt-record-activity-note">'+esc(TT_LOG_ACTIVITY_NOTE)+'</p></section>';
};
const logInitials=name=>String(name||'Signed member').trim().split(/\s+/).filter(Boolean).slice(0,2).map(word=>Array.from(word)[0].toUpperCase()).join('');
const logRowTime=value=>validTime(value)?formatTimeTrackerClock(value,{seconds:true}):'—';
const logRowDate=value=>new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}).format(new Date(value));
const locationLabel=value=>value==='Office-Base Duty'?'Office':value==='Offsite (Home)'?'Offsite · Home':value;
export {logInitials,logRowTime,logRowDate,locationLabel,phtDate,phtTime,dateTime,durationLabel,ratio,widthBucket,manualEntryBy as timeTrackerManualEntryBy};
const logIcon=body=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+body+'</svg>';
const icons={
 filter:logIcon('<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
 chevron:logIcon('<path d="m6 9 6 6 6-6"/>'),
 calendar:logIcon('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
 edit:logIcon('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
 delete:logIcon('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>'),
 clear:logIcon('<path d="m6 6 12 12M18 6 6 18"/>'),
 add:logIcon('<path d="M12 5v14M5 12h14"/>'),
 export:logIcon('<path d="M12 4v11m-5-4 5 5 5-5M5 20h14"/>'),
 refresh:logIcon('<path d="M20 4v5h-5M20 9a8 8 0 1 0 0 6"/>'),
 info:logIcon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>')
};
const iconButton=(action,label,icon,disabled=false,cls='')=>'<button type="button" class="tt-log-icon '+cls+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" data-action="'+action+'"'+(disabled?' disabled':'')+'>'+icons[icon]+'</button>';
const field=(label,id,values,selected)=>'<label class="tt-log-filter-field"><span>'+label+'</span>'+choices(id,values,selected)+'</label>';

// CP-TT-LOG-03: Arrival, OT Starts, Regular and OT columns; Work Duration is the day's total.
export const TT_LOG_COLUMNS=Object.freeze([["in","Clock In"],["person","Employee"],["location","Working Location"],["department","Department"],["arrival","Arrival"],["out","Clock Out"],["regular","Regular"],["overtime","OT"],["duration","Total"],["status","Status"],["holiday","Holiday"]]);
const LOG_WIDTH_MIN=96,LOG_WIDTH_MAX=960,LOG_WIDTH_STEP=16;
export function boundTimeTrackerLogWidth(value){
 return Math.max(LOG_WIDTH_MIN,Math.min(LOG_WIDTH_MAX,Math.round((Number(value)||LOG_WIDTH_MIN)/LOG_WIDTH_STEP)*LOG_WIDTH_STEP));
}
/** Width-only presentation state. Numeric, bounded data attributes select static CSP-safe CSS. */
export function startTimeTrackerLogColumnResize(root){
 const doc=root?.ownerDocument;
 const win=doc?.defaultView;
 if(!win||!root.querySelector)return ()=>{};
 let widths=null,drag=null;
 const tableFor=handle=>handle?.closest('.tt-log-table');
 const readWidths=table=>Object.fromEntries(TT_LOG_COLUMNS.map(([key],i)=>[
  key,boundTimeTrackerLogWidth(table.tHead.rows[0].cells[i+1].getBoundingClientRect().width)
 ]));
 const apply=(table,values)=>{
  if(!table||!values)return;
  table.classList.add('tt-log-width-adjusted');
  for(const [key] of TT_LOG_COLUMNS){
   table.setAttribute('data-tt-log-width-'+key,String(values[key]));
   table.querySelector('[data-tt-log-resize="'+key+'"]')?.setAttribute('aria-valuenow',String(values[key]));
  }
 };
 const hydrate=()=>{
  const table=root.querySelector('.tt-log-table');
  if(!table)return;
  if(widths)apply(table,widths);
  else for(const [key] of TT_LOG_COLUMNS){
   const handle=table.querySelector('[data-tt-log-resize="'+key+'"]');
   if(handle)handle.setAttribute('aria-valuenow',String(boundTimeTrackerLogWidth(handle.parentElement.getBoundingClientRect().width)));
  }
 };
 const observer=new win.MutationObserver(hydrate);
 observer.observe(root,{childList:true,subtree:true});
 const handleFor=event=>event.target?.closest?.('[data-tt-log-resize]');
 const down=event=>{
  const handle=handleFor(event),table=tableFor(handle);
  if(!table||event.button!==0||drag)return;
  const key=handle.dataset.ttLogResize;
  if(!TT_LOG_COLUMNS.some(([k])=>k===key))return;
  widths=widths||readWidths(table);
  drag={table,key,x:event.clientX,start:widths[key],pointerId:event.pointerId};
  apply(table,widths);
  handle.setPointerCapture?.(event.pointerId);
  event.preventDefault();
 };
 const move=event=>{
  if(!drag||event.pointerId!==drag.pointerId)return;
  widths={...widths,[drag.key]:boundTimeTrackerLogWidth(drag.start+event.clientX-drag.x)};
  apply(drag.table,widths);
 };
 const end=event=>{if(drag&&event.pointerId===drag.pointerId)drag=null;};
 const keyboard=event=>{
  const handle=handleFor(event),table=tableFor(handle);
  if(!table||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const key=handle.dataset.ttLogResize;
  widths=widths||readWidths(table);
  const next=event.key==='Home'?LOG_WIDTH_MIN:event.key==='End'?LOG_WIDTH_MAX:
   widths[key]+(event.key==='ArrowRight'?LOG_WIDTH_STEP:-LOG_WIDTH_STEP);
  widths={...widths,[key]:boundTimeTrackerLogWidth(next)};
  apply(table,widths);
  event.preventDefault();
 };
 root.addEventListener('pointerdown',down);
 root.addEventListener('keydown',keyboard);
 win.addEventListener('pointermove',move);
 win.addEventListener('pointerup',end);
 win.addEventListener('pointercancel',end);
 hydrate();
 return ()=>{
  observer.disconnect();
  root.removeEventListener('pointerdown',down);
  root.removeEventListener('keydown',keyboard);
  win.removeEventListener('pointermove',move);
  win.removeEventListener('pointerup',end);
  win.removeEventListener('pointercancel',end);
 };
}

/** Show only finalized Work Duration in the attendance Log. */
export function timeTrackerLogWorkDuration(row){
 if(!row||row.status!=='Completed'||!validTime(row.clockIn)||!validTime(row.clockOut)||
    Date.parse(row.clockOut)<Date.parse(row.clockIn))return '';
 const ms=Number.isSafeInteger(row.workDurationMs)&&row.workDurationMs>=0?
  row.workDurationMs:completedLogWorkDurationMs(row.clockIn,row.clockOut);
 return durationLabel(ms);
}

/** CP-TT-LOG-04: regular hours, final OT hours and total for one log.
 * OT is what the employee was granted, not wall-clock time after the shift end:
 * the log's OT ledger when the snapshot carries it, otherwise the approved OT
 * request for that date (requested minus the 30-minute break at 4h or more).
 * Regular is the rest of the day, so a 9-hour shift stays 9 hours even when the
 * stored clock-out still follows the pre-policy rule. Active logs show only when
 * the shift started and when OT starts. OJT logs have no OT split. */
export function timeTrackerLogHours(row,otDays=null){
 const empty={regularMs:null,overtimeMs:null,totalMs:null,otStartAt:null,shiftStartAt:null};
 if(!row||!validTime(row.clockIn))return empty;
 // Frozen signed OJT credit wins. Never use current policy to reconstruct legacy rows.
 if(row.isOjt&&row.status==='Completed'&&validTime(row.clockOut)&&Date.parse(row.clockOut)>=Date.parse(row.clockIn)&&
  row.shiftPolicy?.policyVersion==='CP-TT-UNIFIED-OJT-POLICY-01'){
  const p=row.shiftPolicy;
  return {regularMs:p.creditedRegularMs,overtimeMs:p.creditedOtMs,totalMs:p.creditedTotalMs,
   shiftStartAt:Date.parse(p.shiftCreditStart),otStartAt:p.creditedOtMs>0?Date.parse(p.regularShiftEnd):null};
 }
 // Historical OJT rows have no frozen policy yet; do not reconstruct it from today's rules.
 if(row.isOjt&&row.status==='Active'&&row.shiftPolicy){
  const policy=row.shiftPolicy;
  return {...empty,shiftStartAt:validTime(policy.shiftCreditStart)?Date.parse(policy.shiftCreditStart):null,
   otStartAt:policy.paidOtMinutes>0&&validTime(policy.regularShiftEnd)?Date.parse(policy.regularShiftEnd):null};
 }
 const split=!row.isOjt&&row.classification!=='Administrative closure';
 // CP-TT-LOG-OJT-SHIFT-START-01: OJT rows without a frozen OJT policy are credited from
 // clock-in (completedLogWorkDurationMs), so their 9-hour shift starts at clock-in.
 const ojtFromClockIn=row.isOjt&&row.classification!=='Administrative closure';
 const shiftStartAt=split?timeTrackerShiftCreditStart(row.ownerId,row.clockIn):ojtFromClockIn?Date.parse(row.clockIn):null;
 const otStart=split?timeTrackerOtStartAt(row.ownerId,row.clockIn):null;
 const approvedMs=split?(otDayFor(row,otDays)?.approved||[]).reduce((sum,item)=>sum+item.paidMinutes*60000,0):0;
 if(row.status!=='Completed'||!validTime(row.clockOut)||Date.parse(row.clockOut)<Date.parse(row.clockIn))
  return row.status==='Active'?{...empty,shiftStartAt,otStartAt:approvedMs>0?otStart:null}:empty;
 const total=Number.isSafeInteger(row.workDurationMs)&&row.workDurationMs>=0?
  row.workDurationMs:completedLogWorkDurationMs(row.clockIn,row.clockOut);
 if(total===null)return empty;
 let overtime=0;
 if(split){
  overtime=Number.isInteger(row.overtimeMinutes)&&row.overtimeMinutes>0?row.overtimeMinutes*60000:approvedMs;
 }
 if(split&&expectedShift(row.ownerId,row.clockIn))
  overtime=Math.min(overtime,Math.max(0,total-9*3600000),Math.max(0,Date.parse(row.clockOut)-otStart));
 overtime=Math.min(Math.max(overtime,0),total);
 return {regularMs:total-overtime,overtimeMs:overtime,totalMs:total,shiftStartAt,
  otStartAt:overtime>0?otStart:null};
}
/** CP-TT-LOG-03: OT requests per employee and Philippine date, for row colours
 * and the Log details. Approved wins over pending. */
export function timeTrackerLogOtDays(otRequests=[]){
 const days=new Map();
 for(const r of Array.isArray(otRequests)?otRequests:[]){
  if(!r||!['Submitted','Approved'].includes(r.status)||typeof r.ownerId!=='string'||
     !/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')||!Number.isInteger(r.durationMinutes)||r.durationMinutes<=0)continue;
  const key=r.ownerId.startsWith('ojt:')?(r.attendanceRecordId?.startsWith('ojt:')?'record:'+r.ownerId+'|'+r.date+'|'+r.attendanceRecordId:null):r.ownerId+'|'+r.date;
  if(!key)continue;
  const day=days.get(key)||{pending:[],approved:[]};
  (r.status==='Approved'?day.approved:day.pending).push({
   requestedMinutes:r.durationMinutes,
   paidMinutes:r.durationMinutes>=240?r.durationMinutes-30:r.durationMinutes,
   reviewerName:typeof r.reviewerName==='string'?r.reviewerName:'',
   decidedAt:validTime(r.decidedAt)?r.decidedAt:null});
  days.set(key,day);
 }
 return days;
}
const otDayFor=(row,otDays)=>row?otDays?.get(row.isOjt?'record:'+row.ownerId+'|'+manilaDay(row.clockIn)+'|'+row.id:row.ownerId+'|'+manilaDay(row.clockIn))||null:null;
const arrivalLabel=classification=>classification==='Late'?'Late':
 ['On time','Flexible'].includes(classification)?'On-Time':'—';
const hoursText=ms=>Number.isFinite(ms)?durationLabel(ms):'—';
const otStartText=ms=>Number.isFinite(ms)?formatTimeTrackerClock(new Date(ms).toISOString()):'—';
/** Under Regular: when the paid 9-hour shift starts (6 AM for a 5:51 AM arrival). */
const shiftStartNote=ms=>Number.isFinite(ms)?'9 Hour Shift Starts at '+otStartText(ms):'';
/** Under OT: when overtime starts. Only shown once OT is approved. */
const otStartNote=ms=>Number.isFinite(ms)?'OT Starts at '+otStartText(ms):'';
/** 'approved' | 'pending' | '' for the employee's OT on this log's date. */
const otStateFor=(row,otDays)=>{
 const day=otDayFor(row,otDays);
 return day?.approved.length?'approved':day?.pending.length?'pending':'';
};
/** Text for the OT cell: final OT, "Pending" while only a request is waiting, else —. */
const overtimeCellText=(hours,otState)=>hours.overtimeMs>0?durationLabel(hours.overtimeMs):
 otState==='pending'?'Pending':hoursText(hours.overtimeMs);
export {otDayFor as timeTrackerLogOtDay,otStateFor as timeTrackerLogOtState,arrivalLabel as timeTrackerLogArrival,
 hoursText as timeTrackerLogHoursText,otStartText as timeTrackerLogOtStartText,overtimeCellText as timeTrackerLogOvertimeText,
 shiftStartNote as timeTrackerLogShiftStartNote,otStartNote as timeTrackerLogOtStartNote};

/** Display-only OT evidence from the signed snapshot, never an attendance mutation.
 * Match employee and Philippine clock-in date. Prefer an explicit attendance
 * binding; unbound legacy/manual approvals require one unambiguous session.
 * Count the full authorized history before applying Log filters.
 */
export function timeTrackerLogApprovedOtRecords(records=[],otRequests=[],otContractActive=false){
 const matched=new Set();
 if(otContractActive!==true||!Array.isArray(records)||!Array.isArray(otRequests))return matched;
 const key=(owner,date)=>owner+'|'+date;
 const byDay=new Map();
 for(const row of safeRows(records)){
  if(typeof row.ownerId!=='string')continue;
  if(row.isOjt||row.department==='OJT'){
   if(!row.ownerId.startsWith('ojt:')||!row.id.startsWith('ojt:'))continue;
  }else if(!row.ownerId.startsWith('cloud:'))continue;
  const day=key(row.ownerId,manilaDay(row.clockIn));
  const group=byDay.get(day)||[];
  group.push(row);
  byDay.set(day,group);
 }
 for(const request of otRequests){
  if(request?.status!=='Approved'||!Number.isInteger(request.durationMinutes)||request.durationMinutes<=0)continue;
  if(request.ownerId?.startsWith('ojt:')&&!request.attendanceRecordId?.startsWith('ojt:'))continue;
  const group=byDay.get(key(request.ownerId,request.date))||[];
  const candidates=request.attendanceRecordId!=null?
   group.filter(row=>row.id===request.attendanceRecordId):group;
  if(candidates.length!==1)continue;
  const row=candidates[0];
  if(request.attendanceClockInAt!=null&&
     (!validTime(request.attendanceClockInAt)||Date.parse(request.attendanceClockInAt)!==Date.parse(row.clockIn)))continue;
  if(row.status!=='Completed'||row.classification==='Administrative closure'||!validTime(row.clockOut))continue;
  if(row.isOjt&&row.shiftPolicy?.policyVersion){
   if(row.shiftPolicy.creditedOtMs>0)matched.add(row);
   continue;
  }
  const regularMs=TT_REGULAR_WORK_MINUTES*60000;
  if(creditedAttendanceMs(row.clockIn,row.clockOut)<=regularMs||
     (Number.isSafeInteger(row.workDurationMs)&&row.workDurationMs<=regularMs))continue;
  matched.add(row);
 }
 return matched;
}

/** CP-TT-LOG-LEAVE-01: an approved leave day, read-only and without clock times.
 * It carries no checkbox and no detail dialog: there is no record to open. */
const leaveRow=(r,query='')=>{
 const hidden=query&&!searchText(r).includes(query.toLocaleLowerCase().trim());
 const label=r.statusLabel||timeTrackerReportLeaveLabel(r);
 const tone=r.leave?.conflict?'tt-log-badge-unknown':r.leave?.paid?'tt-log-badge-leave':'tt-log-badge-unpaid';
 const hours=durationLabel(Number.isFinite(r.creditedMs)?r.creditedMs:0);
 return '<tr class="tt-log-filterable tt-log-leave-row" data-record-id="'+esc(r.id)+
  '" data-log-search="'+esc(searchText(r))+'" data-tt-leave="true"'+(hidden?' hidden':'')+'>'+
  '<td class="tt-log-check-cell"></td>'+
  '<td colspan="'+TT_LOG_COLUMNS.length+'"><div class="tt-log-row-summary tt-log-leave-summary">'+
   '<span class="tt-log-row-clock" title="'+esc(phtDate(r.clockIn))+'"><strong>—</strong>'+
    '<span class="tt-log-leave-tag">On leave</span></span>'+
   '<span class="tt-log-row-person"><span class="tt-log-avatar" aria-hidden="true">'+memberAvatarContent(logInitials(r.name),r.ownerId)+
    '</span><strong title="'+esc(r.name||'Signed member')+'">'+esc(r.name||'Signed member')+
    '</strong><small class="tt-log-row-date">'+esc(logRowDate(r.clockIn))+'</small></span>'+
   '<span class="tt-log-row-location" title="Approved leave · no attendance recorded">Leave</span>'+
   '<span class="tt-log-row-department" title="'+esc(r.department||'Unassigned')+'">'+esc(r.department||'Unassigned')+'</span>'+
   '<span class="tt-log-row-arrival">—</span>'+
   '<span class="tt-log-row-out">—</span>'+
   '<span class="tt-log-row-regular" title="Approved leave counted as a regular shift"><strong>'+esc(hours)+'</strong></span>'+
   '<span class="tt-log-row-overtime"><strong>'+esc(durationLabel(0))+'</strong></span>'+
   '<span class="tt-log-row-duration" title="Approved leave counted as a regular shift">'+esc(hours)+'</span>'+
   '<span class="tt-log-row-status"><span class="tt-log-badge '+tone+'" title="'+esc(label)+'">'+esc(label)+'</span></span>'+
   holidayCell(r)+
  '</div></td></tr>';
};

const sessionRow=(r,query='',now=new Date(),gpsOptions={})=>{
 if(r.leave)return leaveRow(r,query);
 const hidden=query&&!searchText(r).includes(query.toLocaleLowerCase().trim());
 const selected=gpsOptions.selectedIds?.includes(r.id)===true;
 const viewing=gpsOptions.expandedRecordIds?.includes(r.id)===true;
 const done=r.status==='Completed';
 const state=r.classification==='Administrative closure'?
  'Administrative closure':done?'Completed':r.status==='Active'?'Active':'Unknown';
 const approvedOt=r.isOjt&&r.shiftPolicy?.policyVersion?r.shiftPolicy.creditedOtMs>0:gpsOptions.approvedOtRecords?.has(r)===true||r.overtimeMinutes>0;
 const clockOutText=validTime(r.clockOut)?formatTimeTrackerClock(r.clockOut,{seconds:true})+(approvedOt?' - OT':''):'—';
 const hours=timeTrackerLogHours(r,gpsOptions.otDays);
 const otState=otStateFor(r,gpsOptions.otDays);
 const arrival=arrivalLabel(r.classification);
 return '<tr class="tt-log-filterable aps-record-selectable'+(selected?' is-selected board-row-selected':'')+(viewing?' is-viewing':'')+
  '" aria-selected="'+selected+'" data-record-id="'+esc(r.id)+'" data-log-search="'+esc(searchText(r))+'"'+
  (hidden?' hidden':'')+'>'+
  '<td class="tt-log-check-cell">'+(gpsOptions.adminFullAccess?'<button type="button" class="tt-log-checkbox" role="checkbox" aria-checked="'+selected+'" aria-label="Select '+esc(r.name||'employee')+'" data-action="tt-log-row-select" data-record-id="'+esc(r.id)+'"'+(gpsOptions.adminBusy?' disabled':'')+'>'+(selected?'✓':'')+'</button>':'')+'</td>'+
  '<td colspan="'+TT_LOG_COLUMNS.length+'"><details class="tt-log-detail" data-record-id="'+esc(r.id)+'">'+
   '<summary class="tt-log-row-summary" data-action="tt-log-open-detail" data-record-id="'+esc(r.id)+
    '" aria-haspopup="dialog" aria-label="Open attendance details for '+esc(r.name||'employee')+'">'+
   '<span class="tt-log-row-clock" title="'+esc(phtDate(r.clockIn))+'"><strong>'+esc(logRowTime(r.clockIn))+'</strong>'+
    ((r.location==='Offsite (Home)'||isTimeTrackerFieldLocation(r.location))&&r.workNote?' <span class="tt-log-work-plan" title="'+esc(r.workNote)+'">'+esc(r.workNote)+'</span>':'')+
    manualEntryBadge(r.manualEntry)+'</span>'+
   '<span class="tt-log-row-person"><span class="tt-log-avatar" aria-hidden="true">'+memberAvatarContent(logInitials(r.name),r.ownerId)+'</span><strong title="'+esc(r.name||'Signed member')+'">'+esc(r.name||'Signed member')+'</strong><small class="tt-log-row-date">'+esc(logRowDate(r.clockIn))+'</small></span>'+
   '<span class="tt-log-row-location" title="'+esc(r.location||'Unspecified')+'">'+esc(locationLabel(r.location||'Unspecified'))+'</span>'+
   '<span class="tt-log-row-department" title="'+esc(r.isOjt?'OJT intern · Shared login':r.department||'Unassigned')+'">'+esc(r.department||'Unassigned')+'</span>'+
   (shiftChangeFor(r)?'<span class="tt-log-row-arrival has-shift'+(arrival==='Late'?' is-late':arrival==='On-Time'?' is-ontime':'')+'" title="'+esc(r.classification||'')+'"><strong>'+esc(arrival)+'</strong>'+shiftChangeBadge(r)+'</span>':
    '<span class="tt-log-row-arrival'+(arrival==='Late'?' is-late':arrival==='On-Time'?' is-ontime':'')+'" title="'+esc(r.classification||'')+'">'+esc(arrival)+'</span>')+
   '<span class="tt-log-row-out" title="'+esc(validTime(r.clockOut)?phtDate(r.clockOut)+(approvedOt?' · Approved OT · '+clockOutText:''):'')+'">'+esc(clockOutText)+clockOutConfirmBadge(r)+'</span>'+
   '<span class="tt-log-row-regular" title="Regular hours; unpaid lunch excluded"><strong>'+esc(hoursText(hours.regularMs))+'</strong>'+
    (shiftStartNote(hours.shiftStartAt)?'<small>'+esc(shiftStartNote(hours.shiftStartAt))+'</small>':'')+'</span>'+
   '<span class="tt-log-row-overtime'+(hours.overtimeMs>0?' has-ot':'')+'" title="'+esc(otState==='pending'?'Overtime pending approval':'Final overtime added to this log')+'">'+
    '<strong>'+esc(overtimeCellText(hours,otState))+'</strong>'+
    (otStartNote(hours.otStartAt)?'<small>'+esc(otStartNote(hours.otStartAt))+'</small>':'')+'</span>'+
   '<span class="tt-log-row-duration" title="Total work duration; unpaid lunch overlap excluded">'+
    esc(timeTrackerLogWorkDuration(r))+'</span><span class="tt-log-row-status"><span class="tt-log-badge '+(done?'tt-log-badge-done':
    state==='Active'?'tt-log-badge-active':'tt-log-badge-unknown')+'">'+esc(state)+'</span></span>'+holidayCell(r)+
  '</summary>'+(gpsOptions.expandedRecordIds?.includes(r.id)?'':safeSessionDetails(r,now,r.isOjt&&gpsOptions.ojtAdminEligible!==true?{...gpsOptions,adminEligible:false}:gpsOptions))+'</details></td></tr>';
};
export function timeTrackerLogModel({records=[],scope='OWN_ATTENDANCE_ONLY',filters={},now=new Date(),otRequests=[],otContractActive=false,selectedIds=[]}={}){
 const options={...TT_LOG_DEFAULT_FILTERS,...filters};
 const rows=filterTimeTrackerLogRows(records,{...options,search:''},now);
 const visible=filterTimeTrackerLogRows(records,options,now);
 const approvedOtRecords=timeTrackerLogApprovedOtRecords(records,otRequests,otContractActive);
 const otDays=timeTrackerLogOtDays(otRequests);
 // CP-TT-LOG-LEAVE-01: leave rows are read-only, so they never count as selectable.
 const editableVisible=visible.some(row=>!row.isOjt&&!row.leave);
 const standardSelected=selectedIds.filter(id=>rows.some(row=>row.id===id&&!row.isOjt));
 const query=String(options.search??'').slice(0,120);
 const summary=timeTrackerLogSummary(rows,now);
 const places=[...new Set(safeRows(records).map(r=>r.location).
  filter(v=>TT_LOCATIONS.includes(v)))].sort();
 const scopeLabel=scope==='AUTHORIZED_WORKSPACE_TEAM'?'Authorized team history':'Your attendance history';
 const totals=timeTrackerLogSummary(safeRows(records).filter(r=>!options.date||manilaDay(r.clockIn)===options.date),now);
 const departments=[...new Set(safeRows(records).map(r=>r.department||'Unassigned'))].sort();
 const visibleStandard=visible.filter(r=>!r.isOjt&&!r.leave);
 const allSelected=visibleStandard.length>0&&visibleStandard.every(r=>standardSelected.includes(r.id));
 const someSelected=visibleStandard.some(r=>standardSelected.includes(r.id));
 const selectionLabel=allSelected?'true':someSelected?'mixed':'false';
 return {options,range:timeTrackerLogRange(options,now),rows,visible,approvedOtRecords,otDays,editableVisible,standardSelected,query,summary,places,scopeLabel,totals,departments,visibleStandard,allSelected,someSelected,selectionLabel};
}

export function renderTimeTrackerLog({
 records=[],scope='OWN_ATTENDANCE_ONLY',filters={},now=new Date(),busy=false,
 otRequests=[],otContractActive=false,
 gpsEligible=false,gpsData=null,gpsBusy=false,gpsError='',gpsErrorRecordId='',
 expandedRecordIds=[],mapEnabled=false,mapTheme='map',
 adminEligible=false,adminFullAccess=adminEligible,adminCanCreate=adminFullAccess,adminDirectory=[],adminDepartments=[],selectedIds=[],adminEditor=null,adminDeleteConfirm=null,
 ojtAdminEligible=adminEligible,adminBusy=false,adminError='',adminSuccess=''
}={}){
 const {options,rows,visible,approvedOtRecords,otDays,editableVisible,standardSelected,query,summary,places,scopeLabel,totals,departments,allSelected,someSelected,selectionLabel}=timeTrackerLogModel({records,scope,filters,now,otRequests,otContractActive,selectedIds});
 return '<section class="tt-log tt-log-command" aria-label="'+scopeLabel+'" data-tt-log-reference>'+
  '<header class="tt-log-reference-header"><h2>Attendance Log</h2>'+
   '<section class="tt-log-controls" aria-label="Attendance Log filters">'+
    '<label class="tt-log-search"><span class="tt-log-filter-label">Search employee or department</span>'+
     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>'+
     '<input type="search" id="tt-log-search" maxlength="120" value="'+esc(options.search)+
      '" placeholder="Search employee or department" autocomplete="off" data-aps-search-native></label>'+
    '</section>'+
   (options.employeeId?'<button class="tt-log-employee-clear" type="button" data-action="tt-log-employee-clear">Clear employee filter</button>':'')+'</header>'+
  '<nav class="tt-log-flat-stats" aria-label="Signed attendance history snapshot">'+
   [['all','All sessions',totals.sessions],['today','Today',totals.today],['Completed','Completed',totals.completed],['Active','Active',totals.active]].map(([key,label,count])=>
    '<button type="button" class="tt-log-view-tab'+(options.view===key?' is-current':'')+'" aria-pressed="'+(options.view===key)+'" data-action="tt-log-view" data-target="'+key+'">'+label+'<span>'+count+'</span></button>').join('')+
   logRangeControls(timeTrackerLogRange(options,now))+
   // CP-TT-LOG-02: Filter sits at the right end of the view tabs; search is centred above.
   '<div class="tt-log-filter-slot">'+
    '<details class="tt-log-filter-popover"><summary class="tt-log-filter-trigger">'+icons.filter+'Filter'+icons.chevron+'</summary>'+
     '<div class="tt-log-filter-panel"><div class="tt-log-filter-grid">'+
      field('Status','tt-log-status',statuses,options.status)+
      field('Working location','tt-log-location',[['all','All locations'],...places.map(v=>[v,locationLabel(v)])],options.location)+
      field('Department','tt-log-department',[['all','All departments'],...departments.map(v=>[v,v])],options.department)+
      field('Sort by','tt-log-sort',sortModes,options.sort)+
     '</div><div class="tt-log-filter-footer"><button type="button" data-action="tt-log-filter-reset">Reset</button><button type="button" data-action="tt-log-filter-apply">Apply filters</button></div></div>'+
    '</details>'+'</div>'+
  '</nav>'+
  '<section class="tt-log-panel tt-log-records" aria-label="Attendance Records">'+
   '<div class="tt-log-reference-toolbar">'+
    (adminFullAccess?'<div class="tt-log-admin-toolbar" role="region" aria-label="System Admin attendance record management">'+
     '<div class="tt-log-admin-toolbar-copy"><button type="button" class="tt-log-checkbox" role="checkbox" aria-label="Select visible standard employee records" aria-checked="'+selectionLabel+'" data-action="tt-log-admin-select-visible"'+(!editableVisible||adminBusy?' disabled':'')+'>'+(allSelected?'✓':someSelected?'−':'')+'</button>'+
      '<span class="tt-log-admin-selection-status"><strong class="tt-log-admin-selected">'+selectedIds.length+'</strong> selected</span></div>'+
     '<div class="tt-log-admin-toolbar-actions">'+
      iconButton('tt-log-admin-bulk-edit','Edit selected','edit',!standardSelected.length||adminBusy)+
      iconButton('tt-log-admin-bulk-delete','Delete selected','delete',!standardSelected.length||adminBusy,'tt-log-admin-delete')+
      iconButton('tt-log-admin-clear-selection','Clear selection','clear',!selectedIds.length||adminBusy)+'</div></div>':'<span></span>')+
    '<div class="tt-log-reference-actions">'+
     (adminCanCreate?'<button type="button" data-action="tt-ojt-late-rules"'+(adminBusy?' disabled':'')+'>Intern late rules</button>':'')+
     (adminFullAccess||adminCanCreate?'<button type="button" class="tt-log-add" data-action="tt-log-admin-add"'+(adminBusy||adminEditor||adminDeleteConfirm?' disabled':'')+'>'+icons.add+'Add Log</button>':'')+
     iconButton('tt-log-export','Export CSV','export',busy||!visible.length)+
     iconButton('tt-refresh','Refresh attendance','refresh',busy)+
     iconButton('tt-log-insights','About this page and attendance insights','info')+
    '</div></div>'+
   (adminError&&!adminEditor?'<p class="tt-log-admin-feedback is-error" role="alert">'+esc(adminError)+'</p>':'')+
   (adminSuccess?'<p class="tt-log-admin-feedback is-success" role="status">'+esc(adminSuccess)+'</p>':'')+
   (rows.length?'<div class="tt-log-day"><div class="tt-log-table-scroll">'+
     '<table class="board-table tt-log-table"><colgroup><col class="tt-log-col-check">'+TT_LOG_COLUMNS.map(([key])=>'<col class="tt-log-col-'+key+'">').join('')+'</colgroup><thead><tr>'+
     '<th class="tt-log-check-heading" aria-label="Selection"></th>'+TT_LOG_COLUMNS.map(([key,label])=>
      '<th>'+label+'<span class="tt-log-resize" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize '+label+' column" aria-valuemin="96" aria-valuemax="960" aria-valuenow="160" data-tt-log-resize="'+key+'"></span></th>').join('')+'</tr></thead>'+
     '<tbody>'+rows.map(r=>sessionRow(r,query,now,{
      gpsEligible:!r.isOjt&&gpsEligible,gpsData:r.isOjt?null:gpsData,gpsBusy,gpsError,gpsErrorRecordId,
      expandedRecordIds,mapEnabled:!r.isOjt&&mapEnabled,mapTheme,
      adminEligible,adminFullAccess,adminCanCreate,ojtAdminEligible,
      adminBusy,selectedIds,approvedOtRecords,otDays})).join('')+
     '</tbody></table></div></div>':
     '<p class="tt-log-empty">No authorized attendance sessions match these filters.</p>')+
   (rows.length?'<p id="tt-log-empty-search" class="tt-log-empty"'+
    (visible.length?' hidden':'')+'>No sessions match the current search.</p>':'')+
   '<p class="tt-log-results-count" role="status"><span id="tt-log-visible-count">'+visible.length+'</span> of '+summary.sessions+' authorized sessions</p>'+
  '</section>'+
  '<details class="tt-log-secondary-analytics"><summary>Attendance insights · '+summary.historical+' earlier · '+summary.today+' today</summary>'+
   locationDistribution(rows)+dailyOperations(rows,now)+shiftProgress(rows,now)+
   (!adminEligible?'<p class="tt-log-footnote">Read-only history of authorized sessions, today and earlier.</p>':'')+
   '<p class="tt-log-footnote">Daily operations use the current Philippine date. Search narrows records and CSV only. Click any record to view its details in a popup. Authorized standard employee records can be selected in bulk; OJT corrections are individual. Intern attendance is drawn from the latest signed OJT snapshot.</p>'+
  '</details>'+(adminEditor||adminDeleteConfirm?'':renderTimeTrackerLogDetailDialog({row:rows.find(r=>expandedRecordIds.includes(r.id))||null,now,
    gpsEligible,gpsData,gpsBusy,gpsError,gpsErrorRecordId,mapEnabled,mapTheme,
    adminEligible,adminFullAccess,adminCanCreate,ojtAdminEligible,adminBusy,selectedIds,otDays}))+
   ((adminFullAccess||adminCanCreate)&&adminEditor?.manualClockout?renderTimeTrackerManualClockOut({editor:adminEditor,busy:adminBusy,error:adminError,now}):(adminFullAccess||adminCanCreate)&&adminEditor?.mode==='manual'?renderManualAttendanceEditor({editor:adminEditor,busy:adminBusy,error:adminError,now}):adminEditor?.ojt?renderTimeTrackerOjtAdminEditor({editor:adminEditor,busy:adminBusy,error:adminError}):
    renderTimeTrackerAdminEditor({editor:adminEditor,directory:adminDirectory,departments:adminDepartments,busy:adminBusy,error:adminEditor?adminError:'',timeOnly:adminEditor?.timeOnly===true}))+
   renderTimeTrackerAdminDeleteDialog({confirmation:adminDeleteConfirm,busy:adminBusy})+'</section>';
}

const logCsvCell=value=>{
 const raw=String(value??'');
 const escaped=(/^[=+@-]/.test(raw)||raw.startsWith(String.fromCharCode(9))||
  raw.startsWith(String.fromCharCode(13))||raw.startsWith(String.fromCharCode(10)))?"'"+raw:raw;
 return '"'+escaped.replaceAll('"','""')+'"';
};
/** CSV contains only sanitized, already-authorized Log projections. */
export function timeTrackerLogCsv(rows=[],otDays=null){
 return '\uFEFF'+[
  ['Employee','Department','Location','Clock In','Clock Out','Clock-out Basis','Status','Arrival','Credited Hours',
   'Shift Starts','Regular Hours','OT Hours (final)','OT Starts','Total Hours','Actual Clock Out','Holiday'],
  ...safeRows(rows).map(row=>{
   // CP-TT-REPORTS-LEAVE-41: approved leave rows from Reports (no clock times, never OT).
   if(row.leave){
    const ms=Number.isFinite(row.creditedMs)?row.creditedMs:0,l=row.leave;
    return [row.name||'Signed member',row.department||'','Leave',String(row.clockIn).slice(0,10),'','','Leave',
     l.conflict?l.type+' (clocked in, HR review)':l.type+(l.paid?' (Paid)':' (Unpaid)'),creditedHours(ms),'',durationLabel(ms),durationLabel(0),'',durationLabel(ms),'',''];
   }
   const h=timeTrackerLogHours(row,otDays);
   return [
   row.name||'Signed member',row.department||'',row.location||'',formatTimeTrackerDateTime(row.clockIn),
   row.clockOut?formatTimeTrackerDateTime(row.clockOut):'',row.clockOutBasis||'',row.status||'',row.classification||'',creditedHours(row.creditedMs),
   h.shiftStartAt===null?'':formatTimeTrackerDateTime(new Date(h.shiftStartAt).toISOString()),
   h.regularMs===null?'':durationLabel(h.regularMs),h.overtimeMs===null?'':durationLabel(h.overtimeMs),
   h.otStartAt===null?'':formatTimeTrackerDateTime(new Date(h.otStartAt).toISOString()),
   h.totalMs===null?'':durationLabel(h.totalMs),
   row.clockOutConfirm?.confirmedAt?formatTimeTrackerDateTime(row.clockOutConfirm.confirmedAt):clockOutConfirmView(row)?.value||'',
   row.holiday?row.holiday.name+' ('+row.holiday.label+(row.holiday.local?', '+row.holiday.basis:'')+')':''
  ];})
 ].map(row=>row.map(logCsvCell).join(',')).join('\r\n')+'\r\n';
}

/** Search only rows already authorized and rendered by the signed Log read. */
export function applyTimeTrackerLogSearch(root,query=''){
 const section=root?.querySelector?.('.tt-log');
 if(!section)return false;
 const search=String(query??'').toLocaleLowerCase().trim().slice(0,120);
 let count=0;
 for(const group of section.querySelectorAll('.tt-log-day')){
  let displayed=0;
  for(const row of group.querySelectorAll('.tt-log-filterable')){
   row.hidden=Boolean(search&&!String(row.dataset.logSearch||'').includes(search));
   if(!row.hidden){count++;displayed++;}
  }
  group.hidden=displayed===0;
 }
 const counter=section.querySelector('#tt-log-visible-count');
 if(counter)counter.textContent=String(count);
 const empty=section.querySelector('#tt-log-empty-search');
 if(empty){empty.hidden=count!==0;empty.textContent='No sessions match the current search.';}
 const exportButton=section.querySelector('[data-action="tt-log-export"]');
 if(exportButton)exportButton.disabled=count===0;
 return true;
}
