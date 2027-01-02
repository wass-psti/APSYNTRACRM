/** Reference page presentation: signed records only; no writes. */
import {manilaDay,filterTimeTrackerOverviewRows} from './time-tracker-overview.js';
import {filterTimeTrackerReportRows,summarizeTimeTrackerReports} from './time-tracker-reports.js';
import {timeTrackerCalendarData} from './time-tracker-calendar.js?v=cp-tt-holidays-2027-44-20261217';
import {timeTrackerMyHoursData,TT_MY_HOURS_WEEK_TARGET} from './time-tracker-my-hours.js';
import {formatTimeTrackerDurationMs as hours,formatTimeTrackerHoursMinutes} from './time-tracker-duration-format.js';
import {formatTimeTrackerClock as clock,formatTimeTrackerDateTime} from './time-tracker-time-format.js';
import {classifyTimeTrackerMonitor,formatMonitorDuration,summarizeTimeTrackerMonitorHistory} from './time-tracker-monitor.js';
import {memberAvatarContent} from './member-avatars.js';
import {timeTrackerLogRowsForSnapshot,timeTrackerLogHours,timeTrackerLogOtDays} from './time-tracker-log.js?v=cp-tt-log-row-undefined-01-20261226-cp-tt-ot-row-menu-01-20261229-cp-crm-db-query-01a-dir-07';
import {TT_HOLIDAY_KINDS,timeTrackerHolidayTitle} from './apps/TimeTracker/time-tracker-holidays.js';
import {timeTrackerSortHeader,timeTrackerSortIconMarkup} from './apps/TimeTracker/time-tracker-sort-preference.js';
import {timeTrackerReportLeaveRows,timeTrackerReportLeaveHours,timeTrackerReportLeaveLabel} from './apps/TimeTracker/time-tracker-report-leave.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const H=3600000,D=86400000;
const dayMs=d=>Date.parse(d+'T00:00:00Z');
const dayAt=(d,n)=>new Date(dayMs(d)+n*D).toISOString().slice(0,10);
const dateLabelFormatter=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
const dayLabel=d=>dateLabelFormatter.format(new Date(dayMs(d)));
const weekStart=d=>dayAt(d,-new Date(dayMs(d)).getUTCDay());
const completed=r=>r.status==='Completed'&&Number.isFinite(r.creditedMs)&&r.creditedMs>=0;
const sum=rs=>rs.reduce((n,r)=>n+(completed(r)?r.creditedMs:0),0);
const initials=n=>String(n||'Member').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
// CP-TT-AVATARS-01: callers pass the row; the photo shows when the member has one.
const avatar=(n,row)=>'<span class="ttr-avatar">'+memberAvatarContent(initials(n),row?.ownerId??row?.userId??row?.user_id)+'</span><strong>'+esc(n||'Signed member')+'</strong>';
const chip=(label,tone='neutral')=>'<span class="ttr-chip ttr-'+tone+'">'+esc(label)+'</span>';
const btn=(label,action,attrs='',primary=false)=>'<button type="button" class="ttr-button'+(primary?' ttr-primary':'')+'" data-action="'+action+'" '+attrs+'>'+esc(label)+'</button>';
const refresh=()=>btn('↻','tt-refresh','aria-label="Refresh attendance"');
const header=(title,desc,actions='')=>'<header class="ttr-head"><div><h2>'+esc(title)+'</h2><p>'+esc(desc)+'</p></div><div class="ttr-head-actions">'+actions+'</div></header>';
const metric=(label,value,detail='',tone='')=>'<article class="ttr-metric '+(tone?'ttr-metric-'+tone:'')+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></article>';
const metrics=items=>'<div class="ttr-metrics">'+items.map(x=>metric(...x)).join('')+'</div>';
const panel=(title,html,extra='')=>'<section class="ttr-panel"><header><h3>'+esc(title)+'</h3>'+extra+'</header>'+html+'</section>';
const headerText=h=>h&&typeof h==='object'?h.label||'':h||'';
// Each cell repeats its header's text in data-label: phones show a row as a small card.
// A header is text, or {html,ariaSort,label} for a cell with its own controls (already escaped).
const table=(headers,rows,footer='')=>'<div class="ttr-table-scroll"><table class="ttr-table"><thead><tr>'+headers.map(h=>h&&typeof h==='object'?'<th scope="col"'+(h.ariaSort?' aria-sort="'+esc(h.ariaSort)+'"':'')+'>'+h.html+'</th>':'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map((c,i)=>'<td data-label="'+esc(headerText(headers[i]))+'">'+c+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">No authorized records.</td></tr>')+'</tbody>'+footer+'</table></div>';
const bars=(items,unit='')=>{
 const max=Math.max(1,...items.map(i=>i.value));
 return '<svg class="ttr-bars" viewBox="0 0 560 155" role="img" aria-label="Bar chart">'+items.map((x,i)=>{
  const slot=560/Math.max(1,items.length),w=Math.min(57,slot*.62),h=x.value?Math.max(3,x.value/max*92):3,px=slot*(i+.5)-w/2;
  return '<rect class="'+(x.value?'ttr-bar':'ttr-bar-empty')+'" x="'+px.toFixed(1)+'" y="'+(116-h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="4"/><text x="'+(px+w/2).toFixed(1)+'" y="'+(108-h).toFixed(1)+'" text-anchor="middle">'+esc(x.display??(x.value?x.value+unit:'—'))+'</text><text x="'+(px+w/2).toFixed(1)+'" y="140" text-anchor="middle">'+esc(x.label)+'</text>';
 }).join('')+'</svg>';
};
const donut=(items,center,label)=>{
 const total=items.reduce((n,x)=>n+x.value,0);let offset=0;
 const arcs=items.map((x,i)=>{const v=total?x.value/total*100:0;const markup='<circle class="ttr-donut-'+i+'" cx="65" cy="65" r="49" fill="none" pathLength="100" stroke-width="15" stroke-dasharray="'+v.toFixed(4)+' '+(100-v).toFixed(4)+'" stroke-dashoffset="'+(-offset).toFixed(4)+'" transform="rotate(-90 65 65)"/>';offset+=v;return markup;}).join('');
 return '<div class="ttr-donut-wrap"><svg viewBox="0 0 130 130" role="img" aria-label="'+esc(label)+'"><circle class="ttr-donut-base" cx="65" cy="65" r="49" fill="none" stroke-width="15"/>'+arcs+'<text class="ttr-donut-number" x="65" y="64" text-anchor="middle">'+esc(center)+'</text><text x="65" y="80" text-anchor="middle">'+esc(label)+'</text></svg><div class="ttr-legend">'+items.map((x,i)=>'<div><i class="ttr-key-'+i+'"></i><span>'+esc(x.label)+'</span><b>'+esc(x.value)+'</b></div>').join('')+'</div></div>';
};
const wrap=(view,body)=>'<section class="tt-reference-pages ttr-'+view+'" aria-label="'+esc(view)+'">'+body+'</section>';
const select=(id,label,options,value='')=>'<label>'+esc(label)+' <select class="ttr-button" id="'+id+'">'+options.map(([v,n])=>'<option value="'+esc(v)+'"'+(v===value?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
const sessionTable=rs=>table(['Employee','Date','Clock in','Clock out','Location','Department','Arrival','Status','Credited hours'],rs.map(r=>[avatar(r.name,r),esc(manilaDay(r.clockIn)),esc(clock(r.clockIn)),esc(r.clockOut?clock(r.clockOut):'—'),esc(r.location||'Unspecified'),esc(r.department||'Unassigned'),esc(r.classification||'—'),chip(r.status||'Unknown',r.status==='Completed'?'good':'neutral'),esc(completed(r)?hours(r.creditedMs):'—')]));
const roster=(snapshot)=>{
 const overview=snapshot.overview;if(!overview)return [];
 const broad=overview.scope==='AUTHORIZED_WORKSPACE_TEAM';
 const map=new Map((overview.people||[]).map(p=>[p.ownerId,p]));
 // Public view: the signed shared-read directory lists every active employee.
 const directory=(snapshot.sharedRead?.directory||snapshot.access?.overviewDirectory||[]).filter(x=>x.status==='active'&&(broad||x.id===snapshot.access?.userId));
 for(const x of directory){const id='cloud:'+x.id;if(!map.has(id))map.set(id,{ownerId:id,name:x.display_name||'Signed member',status:'Not in',clockIn:null,clockOut:null,creditedMs:null,lateMinutes:0});}
 return [...map.values()];
};
// CP-TT-VISIBILITY-01: Calendar and Reports use the same workspace-wide signed rows
// as the Log (shared read for Employee/OJT/Supervisor/Finance, team log for HR/Admin).
const rowsOf=s=>s?.status==='VERIFIED_READ'?timeTrackerLogRowsForSnapshot(s):(s?.log?.rows||s?.records||[]);
const statusOf=r=>r.status==='Active'?(r.lateMinutes?'Late':'Working'):r.status==='Completed'?'Completed':'Not in yet';
const peopleRows=people=>people.map(r=>[avatar(r.name,r),chip(statusOf(r),r.status==='Active'?(r.lateMinutes?'warn':'good'):'neutral'),esc(r.clockIn?clock(r.clockIn):'—'),'<strong>'+esc(Number.isFinite(r.creditedMs)?hours(r.creditedMs):'—')+'</strong>']);
const pending=s=>(s.otRequests||[]).filter(r=>r.status==='Submitted');
const otRows=(s,start,end,owner)=>s.access?.otContractActive===true?(s.otRequests||[]).filter(r=>r.status==='Approved'&&(!owner||r.ownerId===owner)&&(!start||r.date>=start)&&(!end||r.date<=end)):null;
const otMinutes=rs=>rs&&rs.every(r=>Number.isSafeInteger(r.durationMinutes)&&r.durationMinutes>=0)?rs.reduce((n,r)=>n+r.durationMinutes,0):null;
const otText=rs=>{const n=otMinutes(rs);return n===null?'—':formatTimeTrackerHoursMinutes(n);};
/** Structured, read-only model shared by the React Reference Overview. */
export function timeTrackerReferenceOverviewModel(snapshot,now,filters={}){
 const overview=snapshot?.overview;
 if(!overview)return null;
 const people=roster(snapshot);
 const today=manilaDay(now);
 const start=weekStart(today);
 const rows=rowsOf(snapshot);
 const week=Array.from({length:7},(_,i)=>{
  const day=dayAt(start,i);
  const value=sum(rows.filter(row=>manilaDay(row.clockIn)===day));
  return {
   label:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i],
   value:value/H,
   display:value?hours(value):'—'
  };
 });
 const weekRows=rows.filter(row=>{
  const day=manilaDay(row.clockIn);
  return day>=start&&day<=today;
 });
 const pendingRows=snapshot.access?.otContractActive===true?pending(snapshot):null;
 const onTime=Math.max(0,overview.peopleCount-overview.lateCount);
 const notIn=people.filter(row=>row.status==='Not in').length;
 const selected=filterTimeTrackerOverviewRows(overview.rows||[],filters);
 const options=key=>[
  ['all','All'],
  ...[...new Set((overview.rows||[]).map(row=>row[key]).filter(Boolean))]
   .sort().map(value=>[value,value])
 ];
 return {
  overview,people,today,todayLabel:dayLabel(today),start,week,
  weekTotal:sum(weekRows),
  pendingRows,
  pendingHours:pendingRows?otText(pendingRows):'OT unavailable',
  onTime,notIn,selected,
  locationOptions:options('location'),
  departmentOptions:options('department')
 };
}

export function renderReferenceOverview(snapshot,now,filters={}){
 const o=snapshot.overview;if(!o)return wrap('overview',header('Overview','Attendance data unavailable.',refresh()));
 const people=roster(snapshot),today=manilaDay(now),start=weekStart(today);
 const week=Array.from({length:7},(_,i)=>{const d=dayAt(start,i),v=sum(rowsOf(snapshot).filter(r=>manilaDay(r.clockIn)===d));return {label:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i],value:v/H,display:v?hours(v):'—'};});
 const pendingRows=snapshot.access?.otContractActive===true?pending(snapshot):null;
 const onTime=Math.max(0,o.peopleCount-o.lateCount),notIn=people.filter(r=>r.status==='Not in').length;
 const body=header('Overview','Today’s attendance at a glance.','<span class="ttr-date">'+esc(dayLabel(today))+'</span>'+refresh())+
 metrics([['Clocked in now',o.activeCount,'of '+people.length+' authorized employees'],['Late today',o.lateCount,'Recorded arrivals'],['On leave','—','Leave data unavailable'],['Awaiting OT approval',pendingRows?pendingRows.length:'—',pendingRows?otText(pendingRows):'OT unavailable','warn']])+
 '<div class="ttr-grid ttr-grid-wide">'+panel('Hours this week',bars(week),'<span>'+esc(hours(sum(rowsOf(snapshot).filter(r=>{const d=manilaDay(r.clockIn);return d>=start&&d<=today;}))))+' total</span>')+panel('Today’s attendance',donut([{label:'On time',value:onTime},{label:'Late',value:o.lateCount},{label:'Not in yet',value:notIn}],o.peopleCount,'clocked in'))+'</div>'+
 '<div class="ttr-grid ttr-grid-wide">'+panel('Who’s in today',table(['Employee','Status','Clocked in','Time worked'],peopleRows(people.slice(0,12))),btn('View attendance log →','tt-tab','data-target="log"'))+panel('Needs your attention','<div class="ttr-attention"><div>'+chip('OT','warn')+'<strong>'+esc(pendingRows?pendingRows.length+' overtime requests need approval':'Overtime availability unverified')+'</strong>'+btn('Review','tt-tab','data-target="ot"')+'</div><div>'+chip('Active','neutral')+'<strong>'+esc(o.stagnantCount+' active sessions at 14h+')+'</strong>'+btn('View','tt-tab','data-target="log"')+'</div><div>'+chip('Late','warn')+'<strong>'+esc(o.lateCount+' employees arrived late today')+'</strong>'+btn('View','tt-tab','data-target="log"')+'</div></div>')+'</div>';
 const rows=o.rows||[],selected=filterTimeTrackerOverviewRows(rows,filters);
 const opts=key=>[['all','All'],...[...new Set(rows.map(r=>r[key]).filter(Boolean))].sort().map(v=>[v,v])];
 const controls='<div class="ttr-filterbar"><label>Search attendance <input class="ttr-button" id="tt-overview-search" type="search" maxlength="120" value="'+esc(filters.search||'')+'"></label>'+
 select('tt-overview-location','Location',opts('location'),filters.location||'all')+
 select('tt-overview-department','Department',opts('department'),filters.department||'all')+
 select('tt-overview-status','Status',[['all','All'],['Active','Active'],['Completed','Completed'],['Late','Late']],filters.status||'all')+
 select('tt-overview-sort','Sort',[['newest','Newest'],['oldest','Oldest']],filters.sort||'newest')+'</div>';
 return wrap('overview',body+panel('Today’s attendance records',controls+sessionTable(selected),btn('Export attendance','tt-overview-export',selected.length?'':'disabled'))+
 '<div class="ttr-grid">'+panel('Clock-ins by hour',bars((o.hourly||[]).map(x=>({label:x.hour+':00',value:x.count}))))+panel('Active work locations',table(['Location','Employees'],(o.locations||[]).map(x=>[esc(x.location),esc(x.count)])))+'</div>');
}
/** CP-TT-SORT-PREF-01: the Reports Date column toggles newest/oldest first for this user. */
function reportDateHeader(order){
 const s=timeTrackerSortHeader(order);
 return {label:'Date',ariaSort:s.ariaSort,html:'<button type="button" class="tt-sort-header" data-action="tt-report-sort-toggle" title="'+esc(s.title)+'">'+
  '<span>Date</span>'+timeTrackerSortIconMarkup(order)+'<span class="tt-sr-only">, '+esc(s.hint)+'</span></button>'};
}
/** CP-TT-HOLIDAYS-01: holiday indicator chip (regular red, special amber, special working grey). */
const holidayChip=h=>h?' <span class="ttr-chip ttr-holiday-'+h.tone+'" title="'+esc(timeTrackerHolidayTitle(h))+'">'+esc(h.short)+'</span>':'';
/** Days each employee worked on a holiday, by type, for HR. Indicator only; pay is not computed. */
function holidayWorkPanel(rows){
 const people=new Map();
 for(const r of rows){
  if(!r.holiday||!r.ownerId)continue;
  const p=people.get(r.ownerId)||{name:r.name||'Signed member',row:r,regular:new Set(),special:new Set(),working:new Set()};
  p[r.holiday.tone].add(r.holiday.day);people.set(r.ownerId,p);
 }
 if(!people.size)return '';
 const list=[...people.values()].sort((a,b)=>a.name.localeCompare(b.name));
 const n=set=>set.size?String(set.size):'—';
 return panel('Worked on holidays',table(['Employee','Regular holiday','Special non-working','Special working'],
  list.map(p=>[avatar(p.name,p.row),esc(n(p.regular)),esc(n(p.special)),esc(n(p.working))])),
  '<span>Days, Philippine calendar · for HR payroll review</span>');
}
// Bound mounted report rows, not the authorized result set or export. Filters
// and totals continue to operate on every matching attendance/leave row.
export const TT_REFERENCE_REPORT_PAGE_SIZE=25;
export function timeTrackerReferenceReportPage(rows,requestedPage=0){
 const pages=Math.max(1,Math.ceil(rows.length/TT_REFERENCE_REPORT_PAGE_SIZE));
 const page=Math.min(pages-1,Math.max(0,Number.isSafeInteger(requestedPage)?requestedPage:0));
 const start=page*TT_REFERENCE_REPORT_PAGE_SIZE;
 return {page,pages,start,rows:rows.slice(start,start+TT_REFERENCE_REPORT_PAGE_SIZE)};
}
function reportPagination(page,count,busy=false){
 if(page.pages===1)return '';
 const control=(label,target,disabled)=>btn(label,'tt-report-page','data-page="'+target+'"'+(disabled||busy?' disabled':''));
 return '<nav class="ttr-filterbar" aria-label="Attendance report pages">'+
  control('Previous',page.page-1,page.page===0)+
  '<span role="status">Showing '+(page.start+1)+'–'+(page.start+page.rows.length)+' of '+count+' records · Page '+(page.page+1)+' of '+page.pages+'</span>'+
  control('Next',page.page+1,page.page===page.pages-1)+'</nav>';
}
export function renderReferenceReports(snapshot,now,period,filters={},busy=false,leave=null){
 // CP-TT-REPORTS-LEAVE-41: approved leave joins the attendance rows (9h regular when paid).
 const attendance=rowsOf(snapshot),leaveRows=timeTrackerReportLeaveRows(leave?.data,attendance);
 const source=[...attendance,...leaveRows],rs=filterTimeTrackerReportRows(source,{period,filters,now});
 const page=timeTrackerReferenceReportPage(rs,filters.page);
 const work=rs.filter(r=>!r.leave),leaveShown=rs.filter(r=>r.leave);
 const names=[...new Map(source.filter(r=>r.ownerId).map(r=>[r.ownerId,r.name||'Signed member']))].sort((a,b)=>a[1].localeCompare(b[1])||a[0].localeCompare(b[0]));
 const today=manilaDay(now);
 const options=[['','All authorized employees'],...names.map(([id,name])=>[id,name+(names.filter(x=>x[1]===name).length>1?' ('+id+')':'')])];
 if(filters.ownerId&&!names.some(x=>x[0]===filters.ownerId))options.push([filters.ownerId,'Previously selected employee (unavailable)']);
 const periods=[['all','All dates'],['today','Today'],['week','This week'],['month','This month'],['custom','Custom date range']];
 const dateFields=period==='custom'?'<div class="ttr-report-dates"><label>From<input class="ttr-button" type="date" id="tt-report-start" max="'+esc(today)+'" value="'+esc(filters.start||'')+'"></label><label>Through<input class="ttr-button" type="date" id="tt-report-end" max="'+esc(today)+'" value="'+esc(filters.end||'')+'"></label></div>':'';
 const fields='<div class="ttr-filterbar ttr-report-toolbar"><label class="ttr-report-search-label">Search employee<input class="ttr-button" type="search" id="tt-report-search" maxlength="120" placeholder="Search employee" value="'+esc(filters.search||'')+'"></label>'+
 select('tt-report-employee','Employee',options,filters.ownerId||'')+select('tt-report-period','Date range',periods,period)+
 select('tt-report-record-status','Status',[['all','All statuses'],['Late','Late'],['Active','Active'],['Completed','Completed']],filters.status||'all')+
 btn('Reset filters','tt-report-reset')+dateFields+'<span data-tt-report-search-status role="status" hidden></span></div>'+
 (period==='custom'&&(!filters.start||!filters.end||filters.start>filters.end)?'<p class="ttr-note" role="status">Select both dates in chronological order.</p>':'');
 // CP-TT-REPORTS-40: Regular / OT / Total per record, the same split the Log uses
 // (paid OT from the OT ledger or approved request; Regular is the rest of the day).
 const otDays=timeTrackerLogOtDays(snapshot?.otRequests||[]);
 const split=new Map(rs.map(r=>[r,r.leave?timeTrackerReportLeaveHours(r):timeTrackerLogHours(r,otDays)]));
 const counted=r=>!!r.leave||completed(r);
 const total=key=>rs.reduce((n,r)=>{const v=split.get(r)[key];return n+(counted(r)&&Number.isFinite(v)?v:0);},0);
 const regularTotal=total('regularMs'),otTotal=total('overtimeMs');
 const cell=(r,key)=>{const v=split.get(r)[key];return counted(r)&&Number.isFinite(v)?hours(v):'—';};
 const credited=regularTotal+otTotal,summary=summarizeTimeTrackerReports(work),late=summary.late;
 const onTime=work.filter(r=>r.classification==='On time').length,unclassified=work.length-onTime-late;
 const paidLeaveDays=leaveShown.filter(r=>r.leave.paid&&!r.leave.conflict).length;
 const weeks=new Map();
 for(const r of rs){const w=weekStart(manilaDay(r.clockIn));const t=split.get(r).totalMs;weeks.set(w,(weeks.get(w)||0)+(counted(r)&&Number.isFinite(t)?t:0));}
 const short=d=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'}).format(new Date(dayMs(d)));
 const weekly=[...weeks].sort((a,b)=>a[0].localeCompare(b[0])).slice(-12).map(([d,v])=>({label:short(d)+'–'+short(dayAt(d,6)),value:v/H,display:hours(v)}));
 const breakdown=[{label:'On time',value:onTime},{label:'Late',value:late},{label:'Unclassified',value:unclassified},...(leaveShown.length?[{label:'Leave',value:leaveShown.length}]:[])];
 const body=header('Reports','Review attendance and hours worked.',btn('↓ Export report','tt-export',rs.length&&!busy?'':'disabled',true))+
 fields+metrics([['Regular hours',hours(regularTotal),paidLeaveDays?'Includes '+paidLeaveDays+' paid leave day'+(paidLeaveDays===1?'':'s'):'Completed sessions'],['Overtime hours',hours(otTotal),'Paid OT · completed sessions'],['Total hours',hours(credited),'Regular + overtime'],['Late arrivals',late,summary.onTimeRate===null?'Recorded arrivals':summary.onTimeRate+'% on time']])+
 '<div class="ttr-grid ttr-grid-wide">'+panel('Hours per week',weekly.length?bars(weekly):'<p class="ttr-note">No attendance in this range.</p>','<span>Regular + overtime</span>')+
 panel('Status breakdown',rs.length?donut(breakdown,rs.length,'records'):'<p class="ttr-note">No matching attendance records.</p>','<span>'+rs.length+' records</span>')+'</div>'+
 '<section class="ttr-panel ttr-report-records" aria-label="Attendance records">'+table(['Employee',reportDateHeader(filters.sort),'Clock in','Clock out','Regular','OT','Total','Status'],page.rows.map(r=>{
  if(r.leave)return [avatar(r.name,r),esc(dayLabel(manilaDay(r.clockIn))),'<span class="ttr-muted">On leave</span>','—',esc(cell(r,'regularMs')),esc(cell(r,'overtimeMs')),'<strong>'+esc(cell(r,'totalMs'))+'</strong>',chip(timeTrackerReportLeaveLabel(r),r.leave.conflict?'warn':r.leave.paid?'leave':'neutral')];
  const status=r.status==='Active'?'Active':r.classification==='On time'?'On time':r.classification==='Late'?'Late':r.status||'Unknown';
  return [avatar(r.name,r),esc(dayLabel(manilaDay(r.clockIn)))+holidayChip(r.holiday),esc(clock(r.clockIn)),esc(r.clockOut?clock(r.clockOut):'—'),esc(cell(r,'regularMs')),esc(cell(r,'overtimeMs')),'<strong>'+esc(cell(r,'totalMs'))+'</strong>',chip(status,status==='On time'?'good':status==='Late'?'warn':'neutral')];
 }))+reportPagination(page,rs.length,busy)+'<p class="ttr-note">'+work.length+' matching sessions'+(leaveShown.length?' · '+leaveShown.length+' leave day'+(leaveShown.length===1?'':'s'):'')+' · Philippine Time</p></section>'+
 holidayWorkPanel(work)+'<p class="ttr-note">Regular and OT follow the Log: OT is paid overtime (approved request, minus the 30-minute break at 4 hours or more); Regular is the rest of the day. Active sessions are not counted until they close. Approved leave with pay counts as a 9-hour regular shift per working day; without pay counts 0; a leave day with a clock-in is flagged for HR and counts 0 leave hours.'+(leave&&!leave.data?' <strong>'+esc(leave.error?'Leave could not be loaded; totals exclude leave.':'Loading approved leave…')+'</strong>':'')+' CSV uses the same filters and columns.</p>';
 return wrap('reports',body);
}
/** Preserve the live search/filter controls and shared CRM shell. Only the
 * report output is reconciled; it is rendered from the same signed snapshot,
 * filters and leave data as a normal full render. */
export function refreshReferenceReportSearch(section,snapshot,now,period,filters,busy,leave){
 if(!section?.isConnected||!section.matches('.ttr-reports'))return false;
 const template=section.ownerDocument.createElement('template');
 template.innerHTML=renderReferenceReports(snapshot,now,period,filters,busy,leave);
 const next=template.content.firstElementChild;
 const oldStart=section.querySelector(':scope > .ttr-metrics');
 const nextStart=next?.querySelector(':scope > .ttr-metrics');
 const oldExport=section.querySelector('.ttr-head [data-action="tt-export"]');
 const nextExport=next?.querySelector('.ttr-head [data-action="tt-export"]');
 if(!oldStart||!nextStart||!oldExport||!nextExport)return false;
 oldExport.disabled=nextExport.disabled;
 const oldOutput=[oldStart,...siblingsAfter(oldStart)],newOutput=[nextStart,...siblingsAfter(nextStart)];
 const oldScroll=section.querySelector('.ttr-report-records .ttr-table-scroll');
 const scroll=oldScroll?{left:oldScroll.scrollLeft,top:oldScroll.scrollTop}:null;
 for(let index=0;index<Math.max(oldOutput.length,newOutput.length);index++){
  const before=oldOutput[index],after=newOutput[index];
  if(!after)before?.remove();
  else if(!before)section.append(after);
  else if(before.outerHTML!==after.outerHTML)before.replaceWith(after);
 }
 const currentScroll=section.querySelector('.ttr-report-records .ttr-table-scroll');
 if(scroll&&currentScroll){currentScroll.scrollLeft=scroll.left;currentScroll.scrollTop=scroll.top;}
 return true;
}
function siblingsAfter(node){
 const nodes=[];
 for(let next=node.nextElementSibling;next;next=next.nextElementSibling)nodes.push(next);
 return nodes;
}
export function renderReferenceCalendar(snapshot,now,month,selectedDay){
 const today=manilaDay(now),m=/^\d{4}-(0[1-9]|1[0-2])$/.test(month)?month:today.slice(0,7);
 const data=timeTrackerCalendarData(rowsOf(snapshot),m,now,snapshot?.holidays),name=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(dayMs(m+'-01')));
 const offset=new Date(dayMs(m+'-01')).getUTCDay(),count=Math.ceil((offset+data.days)/7)*7;
 // CP-TT-HOLIDAYS-01: several entries can share a day (national and an office).
 const holidays=new Map();
 for(const h of data.holidays)holidays.set(h.day,(holidays.has(h.day)?holidays.get(h.day)+' · ':'')+h.name+(h.siteName?' ('+h.siteName+')':''));
 const ot=otRows(snapshot,m+'-01',m+'-'+String(data.days).padStart(2,'0'));
 const grid=Array.from({length:count},(_,i)=>{const d=dayAt(m+'-01',i-offset),entry=data.entries.find(x=>x.day===d);if(!entry)return '<div class="ttr-day ttr-day-out">'+Number(d.slice(8))+'</div>';const holiday=holidays.get(d),requests=ot?.filter(r=>r.date===d)||[];return '<button type="button" class="ttr-day'+(d===today?' ttr-day-today':'')+'" data-action="tt-calendar-day" data-day="'+d+'" aria-pressed="'+(d===selectedDay)+'"><span>'+Number(d.slice(8))+'</span>'+(entry.people?chip(entry.people+' present','good'):'')+(holiday?'<span class="ttr-holiday">'+esc(holiday)+'</span>':'')+(requests.length?chip(requests.length+' approved OT','warn'):'')+'</button>';}).join('');
 const selected=data.entries.find(x=>x.day===selectedDay);
 const body=header('Calendar','Attendance, approved overtime and verified holidays.',refresh())+
 metrics([['Day coverage',data.coverage===null?'—':data.coverage+'%','Days with recorded attendance'],['Leave days','—','Leave data unavailable'],['Approved overtime',otText(ot),'This month'],['Holidays',data.holidays.length,snapshot?.holidays?.source==='server'?'National and office holidays':'Verified national dates']])+
 '<section class="ttr-panel ttr-calendar"><header><div class="ttr-calendar-nav">'+btn('‹','tt-calendar-prev','aria-label="Previous month"')+'<h3>'+esc(name)+'</h3>'+btn('›','tt-calendar-next','aria-label="Next month"')+btn('Today','tt-calendar-today')+'</div><div>'+chip('Attendance','good')+' '+chip('Overtime','warn')+' '+chip('Holiday')+'</div></header><div class="ttr-calendar-scroll"><div class="ttr-weekdays">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="ttr-calendar-grid">'+grid+'</div></div></section>'+
 (selected?panel('Attendance for '+dayLabel(selected.day),table(['Employee','Clock in','Status'],selected.records.map(r=>[avatar(r.name,r),esc(clock(r.clockIn)),esc(r.status)]))):'');
 return wrap('calendar',body+'<div class="ttr-grid">'+panel('Attendance by weekday',bars(data.byWeekday.map(x=>({label:x.name.slice(0,3),value:x.count}))))+panel('Holidays',table(['Date','Holiday','Type','Applies to'],data.holidays.map(x=>[esc(x.day),esc(x.name),holidayChip({tone:TT_HOLIDAY_KINDS[x.kind]?.tone||(x.type==='regular'?'regular':x.type==='working'?'working':'special'),short:TT_HOLIDAY_KINDS[x.kind]?.short||(x.type==='regular'?'Regular holiday':x.type==='working'?'Special working':'Special non-working'),name:x.name,label:'',basis:'',all:[]}),esc(x.siteName||'National')])),snapshot?.holidays?.canManage?btn('Manage holidays','tt-holiday-manage'):'')+'</div>'+panel('Daily attendance trend',table(['Date','Sessions','Employees'],data.entries.filter(x=>x.count).map(x=>[esc(x.day),esc(x.count),esc(x.people)]))));
}
export function renderReferenceHours(snapshot,now,weekOffset,month,selectedDay){
 const model=timeTrackerMyHoursData({records:snapshot.records||[],userId:snapshot.access.userId,weekOffset,month,at:now});
 const byDay=model.week.days.map(d=>{const rows=model.weekRows.filter(r=>manilaDay(r.clockIn)===d),v=sum(rows);return {d,rows,v,label:dayLabel(d).split(',')[0],value:v/H,display:v?hours(v):'—'};});
 const owner=(Array.isArray(snapshot.access.internSessions)?'ojt:':'cloud:')+snapshot.access.userId,ot=otRows(snapshot,model.week.start,model.week.end,owner);
 const recent=Array.from({length:4},(_,i)=>{const m=timeTrackerMyHoursData({records:snapshot.records||[],userId:snapshot.access.userId,weekOffset:Math.max(-104,weekOffset-3+i),at:now});return {label:m.week.label,value:m.weekCreditedMs/H,display:m.weekCreditedMs?hours(m.weekCreditedMs):'—'};});
 const onTime=model.weekRows.filter(r=>r.classification==='On time').length;
 const body=header('My Hours','Your time and attendance this week.',refresh()+btn('+ File Overtime','tt-tab','data-target="ot"',true))+
 metrics([['Hours this week',hours(model.weekCreditedMs),'of '+TT_MY_HOURS_WEEK_TARGET+'h expected'],['Overtime this week',otText(ot),ot?ot.length+' approved requests · requested duration':'OT unavailable'],['Days present',byDay.filter(x=>x.rows.length).length,'Recorded attendance days'],['On-time arrivals',onTime,'of '+(onTime+model.late)+' classified arrivals']])+
 '<div class="ttr-grid">'+panel('Daily hours',bars(byDay),'<span>Target: 9h</span>')+panel('Last 4 weeks',bars(recent),'<span>Target: '+TT_MY_HOURS_WEEK_TARGET+'h</span>')+'</div>'+
 '<section class="ttr-panel"><header><div class="ttr-calendar-nav">'+btn('‹','tt-hours-week-prev','aria-label="Previous week"')+'<h3>'+esc(model.week.label)+'</h3>'+btn('›','tt-hours-week-next','aria-label="Next week"')+btn('This Week','tt-hours-week-current')+'</div></header>'+table(['Day','Clock in','Clock out','Lunch','Hours','Status'],byDay.map(x=>{const r=x.rows[0];const active=x.rows.some(y=>y.status==='Active');return ['<strong>'+esc(dayLabel(x.d))+'</strong>',esc(r?clock(r.clockIn):'—'),esc(active?'Working now':r?.clockOut?clock(r.clockOut):'—'),'—',esc(x.v?hours(x.v):'—'),chip(active?'Working':r?'Present':x.d>model.today?'Upcoming':'No record',active||r?'good':'neutral')];}))+'<p class="ttr-note">Credited hours use the existing unpaid-break and attendance policy. Active sessions are not finalized.</p></section>';
 const offset=new Date(dayMs(model.month+'-01')).getUTCDay();
 const cells=Array.from({length:offset},()=>'<div class="ttr-day ttr-day-out"></div>').join('')+model.days.map(d=>'<button type="button" class="ttr-day'+(d.day===model.today?' ttr-day-today':'')+'" data-action="tt-hours-day" data-day="'+esc(d.day)+'" aria-pressed="'+(d.day===selectedDay)+'"><span>'+d.dayNumber+'</span>'+(d.records.length?chip(hours(d.creditedMs),d.status==='late'?'warn':'good'):'')+'</button>').join('');
 const selected=model.days.find(d=>d.day===selectedDay);
 const personalTable=rs=>table(['Date','Clock in','Clock out','Location','Status','Hours'],rs.map(r=>[esc(manilaDay(r.clockIn)),esc(clock(r.clockIn)),esc(r.clockOut?clock(r.clockOut):'—'),esc(r.location),esc(r.status),esc(completed(r)?hours(r.creditedMs):'—')]));
 return wrap('hours',body+'<section class="ttr-panel ttr-calendar"><header><div class="ttr-calendar-nav">'+btn('‹','tt-hours-month-prev','aria-label="Previous month"')+'<h3>'+esc(model.month)+'</h3>'+btn('›','tt-hours-month-next','aria-label="Next month"')+btn('This Month','tt-hours-month-current')+'</div><span>'+esc(hours(model.monthCreditedMs))+' credited</span></header><div class="ttr-calendar-scroll"><div class="ttr-weekdays">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="ttr-calendar-grid">'+cells+'</div></div></section>'+panel(selected?'Sessions for '+selected.day:'Weekly session details',personalTable(selected?selected.records:model.weekRows)));
}
/** Presentation only: reuse the existing on-demand diagnostic result and bounded history. */
export function renderReferenceMonitor({result=null,history=[],loading=false,error='',now=new Date()}={}){
 const state=classifyTimeTrackerMonitor(result),trend=summarizeTimeTrackerMonitorHistory(history);
 const checks=result?.checks||[],net=result?.network||{};
 const passed=checks.filter(c=>c.status==='PASS').length,failed=checks.length-passed;
 const stamp=result?.sampledAt?formatTimeTrackerDateTime(result.sampledAt,{seconds:true}):'Not checked yet';
 const controls='<span class="ttr-date">'+esc(loading?'Checking…':stamp)+'</span>'+
  btn('Run checks','tt-monitor-refresh',loading?'disabled':'',true)+
  btn('Clear','tt-monitor-clear',!result||loading?'disabled title="Discard in-memory readings"':'title="Discard in-memory readings"');
 const samples=trend.samples.slice(-8).map((x,i)=>({label:String(trend.count-Math.min(8,trend.count)+i+1),value:x.durationMs,display:formatMonitorDuration(x.durationMs)}));
 const body=header('Monitor','API health and operational diagnostics. On demand · No recurring telemetry.',controls)+
  (error?'<p role="alert" class="tt-feedback tt-feedback-error">'+esc(error)+'</p>':'')+
  metrics([['API health',loading?'Checking…':state,'Latest on-demand check',result&&state!=='HEALTHY AT CHECK'?'warn':''],['Signed checks',result?passed+' / '+checks.length:'—','Verified signed responses'],['Failed checks',result?failed:'—','Latest check',failed?'warn':''],['Check duration',result?formatMonitorDuration(net.sampleMs):'—',trend.count+' in-memory samples']])+
  '<div class="ttr-grid ttr-grid-wide">'+panel('Check duration history',samples.length?bars(samples):'<p class="ttr-note">Run checks to collect an on-demand sample.</p>','<span>'+esc(trend.count+' samples')+'</span>')+
   panel('Latest check status',checks.length?donut([{label:'Passed',value:passed},{label:'Failed',value:failed}],checks.length,'checks'):'<p class="ttr-note">No signed checks have been run.</p>')+'</div>'+
  panel('Signed API checks',table(['Check','Status','Duration','Details'],checks.map(c=>[esc(c.name),chip(c.status,c.status==='PASS'?'good':'warn'),esc(formatMonitorDuration(c.durationMs)),esc(c.detail)])))+
  '<p class="ttr-note">Readings are measured only when checks are run. No employee records or persistent telemetry are collected.</p>';
 const client=result?.client||{},server=result?.server;
 const val=x=>x===null||x===undefined?'—':String(x);
 const clientPanel=result?panel('Browser runtime',table(['Metric','Reading'],[['Navigation',formatMonitorDuration(client.navigationMs)],['DOM interactive',formatMonitorDuration(client.domInteractiveMs)],['Resource transfer',Number.isFinite(client.transferBytes)?(client.transferBytes/1024).toFixed(1)+' KiB':'—'],['Slow resources',val(client.slowResources)],['Long tasks',val(client.longTasks)],['JS heap',Number.isFinite(client.heapMb)?client.heapMb+' MiB':'—']].map(x=>x.map(esc)))):'';
 const serverPanel=server?panel('Database health',server.status==='VERIFIED'?table(['Metric','Reading'],[['Connections',val(server.connections)],['Cache hit ratio',server.cacheHitPercent==null?'—':server.cacheHitPercent+'%'],['Committed transactions',val(server.commitCount)],['Rollbacks',val(server.rollbackCount)],['Deadlocks',val(server.deadlocks)]].map(x=>x.map(esc))):'<p class="ttr-note">'+esc(server.status)+'</p>'):'';
 const historyPanel=trend.count?panel('Diagnostic history',table(['Sample time','Status','Duration'],trend.samples.map(x=>[esc(formatTimeTrackerDateTime(x.at,{seconds:true})),esc(x.status),esc(formatMonitorDuration(x.durationMs))]))):'';
 return wrap('monitor',body+clientPanel+serverPanel+historyPanel+'<p class="ttr-note">Browser-observed timings and optional aggregate PostgreSQL counters do not establish a service-level guarantee. Samples are retained only in current browser memory.</p>');
}
