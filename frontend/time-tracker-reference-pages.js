/** Reference page presentation: signed records only; no writes or payroll inference. */
import {manilaDay,filterTimeTrackerOverviewRows} from './time-tracker-overview.js';
import {filterTimeTrackerReportRows,summarizeTimeTrackerReports} from './time-tracker-reports.js';
import {timeTrackerCalendarData} from './time-tracker-calendar.js';
import {timeTrackerMyHoursData,TT_MY_HOURS_WEEK_TARGET} from './time-tracker-my-hours.js';
import {formatTimeTrackerDurationMs as hours} from './time-tracker-duration-format.js';
import {formatTimeTrackerClock as clock,formatTimeTrackerDateTime} from './time-tracker-time-format.js';
import {classifyTimeTrackerMonitor,formatMonitorDuration,summarizeTimeTrackerMonitorHistory} from './time-tracker-monitor.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const H=3600000,D=86400000;
const dayMs=d=>Date.parse(d+'T00:00:00Z');
const dayAt=(d,n)=>new Date(dayMs(d)+n*D).toISOString().slice(0,10);
const dayLabel=d=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'}).format(new Date(dayMs(d)));
const weekStart=d=>dayAt(d,-new Date(dayMs(d)).getUTCDay());
const completed=r=>r.status==='Completed'&&Number.isFinite(r.creditedMs)&&r.creditedMs>=0;
const sum=rs=>rs.reduce((n,r)=>n+(completed(r)?r.creditedMs:0),0);
const initials=n=>String(n||'Member').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
const avatar=n=>'<span class="ttr-avatar">'+esc(initials(n))+'</span><strong>'+esc(n||'Signed member')+'</strong>';
const chip=(label,tone='neutral')=>'<span class="ttr-chip ttr-'+tone+'">'+esc(label)+'</span>';
const btn=(label,action,attrs='',primary=false)=>'<button type="button" class="ttr-button'+(primary?' ttr-primary':'')+'" data-action="'+action+'" '+attrs+'>'+esc(label)+'</button>';
const refresh=()=>btn('↻','tt-refresh','aria-label="Refresh attendance"');
const header=(title,desc,actions='')=>'<header class="ttr-head"><div><h2>'+esc(title)+'</h2><p>'+esc(desc)+'</p></div><div class="ttr-head-actions">'+actions+'</div></header>';
const metric=(label,value,detail='',tone='')=>'<article class="ttr-metric '+(tone?'ttr-metric-'+tone:'')+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></article>';
const metrics=items=>'<div class="ttr-metrics">'+items.map(x=>metric(...x)).join('')+'</div>';
const panel=(title,html,extra='')=>'<section class="ttr-panel"><header><h3>'+esc(title)+'</h3>'+extra+'</header>'+html+'</section>';
const table=(headers,rows,footer='')=>'<div class="ttr-table-scroll"><table class="ttr-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">No authorized records.</td></tr>')+'</tbody>'+footer+'</table></div>';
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
const sessionTable=rs=>table(['Employee','Date','Clock in','Clock out','Location','Department','Arrival','Status','Credited hours'],rs.map(r=>[avatar(r.name),esc(manilaDay(r.clockIn)),esc(clock(r.clockIn)),esc(r.clockOut?clock(r.clockOut):'—'),esc(r.location||'Unspecified'),esc(r.department||'Unassigned'),esc(r.classification||'Unknown'),chip(r.status||'Unknown',r.status==='Completed'?'good':'neutral'),esc(completed(r)?hours(r.creditedMs):'—')]));
const roster=(snapshot)=>{
 const overview=snapshot.overview;if(!overview)return [];
 const broad=overview.scope==='AUTHORIZED_WORKSPACE_TEAM';
 const map=new Map((overview.people||[]).map(p=>[p.ownerId,p]));
 const directory=(snapshot.access?.overviewDirectory||[]).filter(x=>x.status==='active'&&(broad||x.id===snapshot.access?.userId));
 for(const x of directory){const id='cloud:'+x.id;if(!map.has(id))map.set(id,{ownerId:id,name:x.display_name||'Signed member',status:'Not in',clockIn:null,clockOut:null,creditedMs:null,lateMinutes:0});}
 return [...map.values()];
};
const rowsOf=s=>s.log?.rows||s.records||[];
const statusOf=r=>r.status==='Active'?(r.lateMinutes?'Late':'Working'):r.status==='Completed'?'Completed':'Not in yet';
const peopleRows=people=>people.map(r=>[avatar(r.name),chip(statusOf(r),r.status==='Active'?(r.lateMinutes?'warn':'good'):'neutral'),esc(r.clockIn?clock(r.clockIn):'—'),'<strong>'+esc(Number.isFinite(r.creditedMs)?hours(r.creditedMs):'—')+'</strong>']);
const pending=s=>(s.otRequests||[]).filter(r=>r.status==='Submitted');
const otRows=(s,start,end,owner)=>s.access?.otContractActive===true?(s.otRequests||[]).filter(r=>r.status==='Approved'&&(!owner||r.ownerId===owner)&&(!start||r.date>=start)&&(!end||r.date<=end)):null;
const otMinutes=rs=>rs&&rs.every(r=>Number.isFinite(r.durationMinutes)&&r.durationMinutes>=0)?rs.reduce((n,r)=>n+r.durationMinutes,0):null;
const otText=rs=>{const n=otMinutes(rs);return n===null?'—':hours(n*60000);};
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
export function renderReferenceReports(snapshot,now,period,filters={},busy=false){
 const source=rowsOf(snapshot),rs=filterTimeTrackerReportRows(source,{period,filters,now});
 const names=[...new Map(source.filter(r=>r.ownerId).map(r=>[r.ownerId,r.name||'Signed member']))].sort((a,b)=>a[1].localeCompare(b[1])||a[0].localeCompare(b[0]));
 const today=manilaDay(now),days=rs.map(r=>manilaDay(r.clockIn)).sort(),start=days[0],end=days.at(-1);
 const owners=new Set(rs.map(r=>r.ownerId).filter(Boolean));
 const ot=otRows(snapshot,start||'9999-12-31',end||'0000-01-01',filters.ownerId||undefined)?.filter(r=>owners.has(r.ownerId))??null;
 const options=[['','All authorized employees'],...names.map(([id,name])=>[id,name+(names.filter(x=>x[1]===name).length>1?' ('+id+')':'')])];
 if(filters.ownerId&&!names.some(x=>x[0]===filters.ownerId))options.push([filters.ownerId,'Previously selected employee (unavailable)']);
 const fields='<div class="ttr-filterbar">'+select('tt-report-employee','Employee',options,filters.ownerId||'')+
 (period==='custom'?'<label>From <input class="ttr-button" type="date" id="tt-report-start" max="'+esc(today)+'" value="'+esc(filters.start||'')+'"></label><label>Through <input class="ttr-button" type="date" id="tt-report-end" max="'+esc(today)+'" value="'+esc(filters.end||'')+'"></label>':'')+
 select('tt-report-record-status','Status',[['all','All statuses'],['Late','Late'],['Active','Active'],['Completed','Completed']],filters.status||'all')+
 '<label>Search records <input class="ttr-button" type="search" id="tt-report-search" maxlength="120" value="'+esc(filters.search||'')+'"></label>'+btn('Reset filters','tt-report-reset')+'</div>'+
 (period==='custom'&&(!filters.start||!filters.end||filters.start>filters.end)?'<p class="ttr-note" role="status">Select both dates in chronological order.</p>':'');
 // Credited time is authoritative; only the signed request duration is shown as approved OT.
 const credited=sum(rs),late=rs.filter(r=>r.classification==='Late').length;
 const employees=new Map(),weeks=new Map(),otBy=new Map();
 for(const r of rs){const k=r.ownerId||r.name||r.id;const p=employees.get(k)||{name:r.name,days:new Set(),rows:[],late:0};p.days.add(manilaDay(r.clockIn));p.rows.push(r);p.late+=r.classification==='Late'?1:0;employees.set(k,p);const w=weekStart(manilaDay(r.clockIn));weeks.set(w,(weeks.get(w)||0)+(completed(r)?r.creditedMs:0));}
 for(const r of ot||[]){const p=otBy.get(r.ownerId)||{name:r.name,minutes:0,valid:true};if(!Number.isFinite(r.durationMinutes))p.valid=false;else p.minutes+=r.durationMinutes;otBy.set(r.ownerId,p);}
 const weekly=[...weeks].sort((a,b)=>a[0].localeCompare(b[0])).slice(-12).map(([d,v])=>({label:d.slice(5),value:v/H,display:hours(v)}));
 const top=[...otBy.values()].filter(x=>x.valid).sort((a,b)=>b.minutes-a.minutes).slice(0,8);
 const max=Math.max(1,...top.map(x=>x.minutes));
 const periodButtons=[['all','All dates'],['today','Today'],['week','This week'],['month','This month'],['custom','Custom']].map(([k,v])=>btn(v,'tt-report-preset','data-period="'+k+'" aria-pressed="'+(period===k)+'"',period===k)).join('');
 const body=header('Reports','Review and export hours worked.',refresh()+btn('↓ Export report','tt-export',rs.length&&!busy?'':'disabled',true))+
 '<div class="ttr-filterbar"><div>'+btn('Attendance','tt-report-status','data-status="all"',filters?.status!=='Late')+btn('Overtime','tt-tab','data-target="ot"')+btn('Lateness','tt-report-status','data-status="Late"',filters?.status==='Late')+'</div><div>'+periodButtons+'</div></div>'+fields+
 metrics([['Total credited hours',hours(credited),'Completed sessions'],['Regular hours','—','No separate signed regular total'],['Approved overtime',otText(ot),'Approved requests'],['Late arrivals',late,'Recorded arrivals']])+
 '<div class="ttr-grid ttr-grid-wide">'+panel('Hours per week',bars(weekly))+panel('Overtime by employee','<div class="ttr-horizontal">'+(top.map(x=>'<div><span>'+esc(x.name)+'</span><progress max="'+max+'" value="'+x.minutes+'"></progress><b>'+esc(hours(x.minutes*60000))+'</b></div>').join('')||'<p>No approved overtime in range.</p>')+'</div>')+'</div>'+
 panel('Attendance',table(['Employee','Days worked','Regular','Approved OT','Late','Total hours'],[...employees].map(([id,p])=>[avatar(p.name),String(p.days.size),'—',esc(ot?otText(ot.filter(x=>x.ownerId===id)):'—'),String(p.late),'<strong>'+esc(hours(sum(p.rows)))+'</strong>'])));
 const summary=summarizeTimeTrackerReports(rs);
 return wrap('reports',body+panel('Attendance records',sessionTable(rs),'<span>'+rs.length+' matching sessions · Philippine Time</span>')+
 '<div class="ttr-grid">'+panel('Arrival distribution',bars(summary.arrivals.map(x=>({label:String(x.hour).padStart(2,'0')+':00',value:x.count}))))+panel('Department utilization',table(['Department','Sessions','Average credited hours'],summary.departments.map(x=>[esc(x.department),esc(x.count),esc(x.completed?hours(x.creditedMs/x.completed):'—')])))+'</div>'+
 '<p class="ttr-note">Credited hours use persisted attendance values. Only authorized records are shown; CSV uses the same filters.</p>');
}
export function renderReferenceCalendar(snapshot,now,month,selectedDay){
 const today=manilaDay(now),m=/^\d{4}-(0[1-9]|1[0-2])$/.test(month)?month:today.slice(0,7);
 const data=timeTrackerCalendarData(rowsOf(snapshot),m,now),name=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(dayMs(m+'-01')));
 const offset=new Date(dayMs(m+'-01')).getUTCDay(),count=Math.ceil((offset+data.days)/7)*7;
 const holidays=new Map(data.holidays.map(h=>[h.day,h.name]));
 const ot=otRows(snapshot,m+'-01',m+'-'+String(data.days).padStart(2,'0'));
 const grid=Array.from({length:count},(_,i)=>{const d=dayAt(m+'-01',i-offset),entry=data.entries.find(x=>x.day===d);if(!entry)return '<div class="ttr-day ttr-day-out">'+Number(d.slice(8))+'</div>';const holiday=holidays.get(d),requests=ot?.filter(r=>r.date===d)||[];return '<button type="button" class="ttr-day'+(d===today?' ttr-day-today':'')+'" data-action="tt-calendar-day" data-day="'+d+'" aria-pressed="'+(d===selectedDay)+'"><span>'+Number(d.slice(8))+'</span>'+(entry.people?chip(entry.people+' present','good'):'')+(holiday?'<span class="ttr-holiday">'+esc(holiday)+'</span>':'')+(requests.length?chip(requests.length+' approved OT','warn'):'')+'</button>';}).join('');
 const selected=data.entries.find(x=>x.day===selectedDay);
 const body=header('Calendar','Attendance, approved overtime and verified holidays.',refresh())+
 metrics([['Day coverage',data.coverage===null?'—':data.coverage+'%','Days with recorded attendance'],['Leave days','—','Leave data unavailable'],['Approved overtime',otText(ot),'This month'],['Holidays',data.holidays.length,'Verified national dates']])+
 '<section class="ttr-panel ttr-calendar"><header><div class="ttr-calendar-nav">'+btn('‹','tt-calendar-prev','aria-label="Previous month"')+'<h3>'+esc(name)+'</h3>'+btn('›','tt-calendar-next','aria-label="Next month"')+btn('Today','tt-calendar-today')+'</div><div>'+chip('Attendance','good')+' '+chip('Overtime','warn')+' '+chip('Holiday')+'</div></header><div class="ttr-calendar-scroll"><div class="ttr-weekdays">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="ttr-calendar-grid">'+grid+'</div></div></section>'+
 (selected?panel('Attendance for '+dayLabel(selected.day),table(['Employee','Clock in','Status'],selected.records.map(r=>[avatar(r.name),esc(clock(r.clockIn)),esc(r.status)]))):'');
 return wrap('calendar',body+'<div class="ttr-grid">'+panel('Attendance by weekday',bars(data.byWeekday.map(x=>({label:x.name.slice(0,3),value:x.count}))))+panel('Verified holidays',table(['Date','Holiday'],data.holidays.map(x=>[esc(x.day),esc(x.name)])))+'</div>'+panel('Daily attendance trend',table(['Date','Sessions','Employees'],data.entries.filter(x=>x.count).map(x=>[esc(x.day),esc(x.count),esc(x.people)]))));
}
export function renderReferenceHours(snapshot,now,weekOffset,month,selectedDay){
 const model=timeTrackerMyHoursData({records:snapshot.records||[],userId:snapshot.access.userId,weekOffset,month,at:now});
 const byDay=model.week.days.map(d=>{const rows=model.weekRows.filter(r=>manilaDay(r.clockIn)===d),v=sum(rows);return {d,rows,v,label:dayLabel(d).split(',')[0],value:v/H,display:v?hours(v):'—'};});
 const owner='cloud:'+snapshot.access.userId,ot=otRows(snapshot,model.week.start,model.week.end,owner);
 const recent=Array.from({length:4},(_,i)=>{const m=timeTrackerMyHoursData({records:snapshot.records||[],userId:snapshot.access.userId,weekOffset:Math.max(-104,weekOffset-3+i),at:now});return {label:m.week.label,value:m.weekCreditedMs/H,display:m.weekCreditedMs?hours(m.weekCreditedMs):'—'};});
 const onTime=model.weekRows.filter(r=>r.classification==='On time').length;
 const body=header('My Hours','Your time and attendance this week.',refresh()+btn('+ File Overtime','tt-tab','data-target="ot"',true))+
 metrics([['Hours this week',hours(model.weekCreditedMs),'of '+TT_MY_HOURS_WEEK_TARGET+'h expected'],['Overtime this week',otText(ot),ot?ot.length+' approved requests':'OT unavailable'],['Days present',byDay.filter(x=>x.rows.length).length,'Recorded attendance days'],['On-time arrivals',onTime,'of '+(onTime+model.late)+' classified arrivals']])+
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
