import {formatTimeTrackerShortDateTime} from './time-tracker-time-format.js';
/** TimeTracker Calendar — authorized historical sessions and verified PH national holidays.
 * The signed Log snapshot supplies all rows. This module does not query a second registry,
 * access raw GPS, change permissions, create attendance, or claim holiday-pay eligibility.
 */
import {manilaDay} from './time-tracker-overview.js';

const PH_2026_HOLIDAYS=Object.freeze([
 ['2026-01-01','New Year’s Day','regular'],
 ['2026-02-17','Chinese New Year','special'],
 ['2026-02-25','EDSA People Power Revolution Anniversary','working'],
 ['2026-04-02','Maundy Thursday','regular'],
 ['2026-04-03','Good Friday','regular'],
 ['2026-04-04','Black Saturday','special'],
 ['2026-04-09','Araw ng Kagitingan','regular'],
 ['2026-05-01','Labor Day','regular'],
 ['2026-06-12','Independence Day','regular'],
 ['2026-08-21','Ninoy Aquino Day','special'],
 ['2026-08-31','National Heroes Day','regular'],
 ['2026-11-01','All Saints’ Day','special'],
 ['2026-11-02','All Souls’ Day','special'],
 ['2026-11-30','Bonifacio Day','regular'],
 ['2026-12-08','Feast of the Immaculate Conception of Mary','special'],
 ['2026-12-24','Christmas Eve','special'],
 ['2026-12-25','Christmas Day','regular'],
 ['2026-12-30','Rizal Day','regular'],
 ['2026-12-31','Last Day of the Year','special']
].map(([day,name,type])=>Object.freeze({day,name,type})));
// CP-TT-HOLIDAYS-2027-44: Proclamation No. 1427, s. 2026 (signed 2026-09-08).
// Eid'l Fitr and Eid'l Adha are regular holidays proclaimed separately once dated.
const PH_2027_HOLIDAYS=Object.freeze([
 ['2027-01-01','New Year’s Day','regular'],
 ['2027-02-06','Chinese New Year','special'],
 ['2027-02-25','EDSA People Power Revolution Anniversary','working'],
 ['2027-03-25','Maundy Thursday','regular'],
 ['2027-03-26','Good Friday','regular'],
 ['2027-03-27','Black Saturday','special'],
 ['2027-04-09','Araw ng Kagitingan','regular'],
 ['2027-05-01','Labor Day','regular'],
 ['2027-06-12','Independence Day','regular'],
 ['2027-08-21','Ninoy Aquino Day','special'],
 ['2027-08-30','National Heroes Day','regular'],
 ['2027-11-01','All Saints’ Day','special'],
 ['2027-11-02','All Souls’ Day','special'],
 ['2027-11-30','Bonifacio Day','regular'],
 ['2027-12-08','Feast of the Immaculate Conception of Mary','special'],
 ['2027-12-24','Christmas Eve','special'],
 ['2027-12-25','Christmas Day','regular'],
 ['2027-12-30','Rizal Day','regular'],
 ['2027-12-31','Last Day of the Year','special']
].map(([day,name,type])=>Object.freeze({day,name,type})));
export const TT_HOLIDAY_SOURCE='https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/7/99678';
export const TT_HOLIDAY_SOURCES=Object.freeze({
 2026:Object.freeze({label:'2026 Proclamation No. 1006',url:TT_HOLIDAY_SOURCE}),
 2027:Object.freeze({label:'2027 Proclamation No. 1427',url:'https://newsinfo.inquirer.net/2303491/list-holidays-special-non-working-days-for-2027'})
});
const PH_HOLIDAYS=Object.freeze([...PH_2026_HOLIDAYS,...PH_2027_HOLIDAYS]);
/** Built-in national list; CP-TT-HOLIDAYS-01 keeps the editable list in the database. */
export const TT_PH_NATIONAL_HOLIDAYS=PH_HOLIDAYS;
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[char]));
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const two=value=>String(value).padStart(2,'0');
const validMonth=month=>typeof month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
 &&Number(month.slice(0,4))>=2000&&Number(month.slice(0,4))<=2100;
export const timeTrackerCalendarMonth=(now=new Date())=>manilaDay(now).slice(0,7);
export function shiftTimeTrackerCalendarMonth(month,offset){
 if(!validMonth(month)||!Number.isInteger(offset)||Math.abs(offset)>12)
  throw new Error('Invalid calendar month shift');
 const date=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1+offset,1));
 const next=date.toISOString().slice(0,7);
 return validMonth(next)?next:month;
}
export function timeTrackerCalendarHolidays(month){
 if(!validMonth(month))return [];
 // National holidays from Presidential Proclamations No. 1006 (2026) and No. 1427 (2027).
 // Other years and later proclamations are deliberately not inferred.
 return PH_HOLIDAYS.filter(item=>item.day.startsWith(month));
}
const weekdayLabels=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const phtTime=value=>validTime(value)?formatTimeTrackerShortDateTime(value):'—';
const weekDay=day=>new Date(day+'T00:00:00.000Z').getUTCDay();
const monthDays=month=>{
 const year=Number(month.slice(0,4)),m=Number(month.slice(5,7));
 return new Date(Date.UTC(year,m,0)).getUTCDate();
};
/** CP-TT-HOLIDAYS-01: holidays come from the HR list when the snapshot carries it. */
const legacyType={regular:'regular',special_non_working:'special',special_working:'working'};
export function timeTrackerCalendarData(records=[],month,now=new Date(),holidayModel=null){
 const date=new Date(now);
 if(!Number.isFinite(date.getTime())||!validMonth(month))throw Error('Invalid calendar context');
 const today=manilaDay(date);
 const currentMonth=today.slice(0,7);
 const days=monthDays(month);
 // Keep the authorized snapshot in source order. Sort only the daily buckets.
 const rows=[];
 const daily=Array.from({length:days},()=>[]);
 for(const row of Array.isArray(records)?records:[]){
  const clockIn=row?.clockIn;
  if(!validTime(clockIn)||Date.parse(clockIn)>date.getTime())continue;
  const day=manilaDay(clockIn);
  if(!day.startsWith(month))continue;
  rows.push(row);
  daily[Number(day.slice(8))-1].push(row);
 }
 const entries=Array.from({length:days},(_,i)=>{
  const day=month+'-'+two(i+1);
  const recordsForDay=daily[i];
  return Object.freeze({
   day,index:i+1,weekday:weekDay(day),count:recordsForDay.length,
   people:new Set(recordsForDay.map(r=>r.ownerId||r.name||r.id)).size,
   records:Object.freeze(recordsForDay.sort((a,b)=>
    Date.parse(a.clockIn)-Date.parse(b.clockIn)))
  });
 });
 const activeDays=entries.filter(item=>item.count>0);
 const peak=Math.max(0,...entries.map(item=>item.count));
 const eligibleDays=month<currentMonth?days:
  month===currentMonth?Number(today.slice(8)):0;
 const byWeekday=weekdayLabels.map((name,weekday)=>{
  const count=entries.filter(x=>x.weekday===weekday).reduce((sum,x)=>sum+x.count,0);
  const occurrences=entries.filter(x=>x.weekday===weekday&&x.day<=today).length;
  return Object.freeze({name,weekday,count,occurrences,
   average:occurrences?count/occurrences:0});
 });
 return Object.freeze({
  month,days,rows:Object.freeze(rows),entries:Object.freeze(entries),
  sessions:rows.length,activeDays:activeDays.length,peak,
  averagePerActiveDay:activeDays.length?rows.length/activeDays.length:0,
  coverage:eligibleDays?Math.round(activeDays.length/eligibleDays*100):null,
  byWeekday:Object.freeze(byWeekday),
  holidays:Object.freeze(Array.isArray(holidayModel?.holidays)?
   holidayModel.holidays.filter(h=>h.day.startsWith(month)).map(h=>Object.freeze({day:h.day,name:h.name,
    type:legacyType[h.kind]||'special',kind:h.kind,siteName:h.siteName||null,source:h.source||null})):
   timeTrackerCalendarHolidays(month))
 });
}
const heading=(text,meta)=>'<div class="tt-cal-section-title"><strong>'+esc(text)+
 '</strong><span>'+esc(meta)+'</span></div>';
const horizontalBars=(data)=>{
 const max=Math.max(1,...data.map(x=>x.average));
 return '<div class="tt-cal-weekbars">'+data.map(item=>
  '<div class="tt-cal-weekbar"><span>'+item.name+'</span>'+
   '<progress value="'+item.average+'" max="'+max+
   '" aria-label="'+item.name+' average authorized attendance"></progress>'+
   '<strong>'+esc(item.occurrences?item.average.toFixed(1):'—')+'</strong></div>'
 ).join('')+'</div>';
};
const lineChart=data=>{
 const today=manilaDay(data.now);
 const active=data.entries.filter(x=>x.day<=today);
 const max=Math.max(1,...active.map(x=>x.count));
 const width=670,base=180,top=18,h=base-top;
 const count=Math.max(1,data.entries.length);
 const bars=data.entries.map((entry,index)=>{
  if(!entry.count)return '';
  const barWidth=Math.max(5,Math.min(16,640/count-5));
  const x=16+index*(640/count);
  const height=Math.max(3,(entry.count/max)*h);
  return '<rect class="tt-cal-trend-bar" x="'+x.toFixed(1)+'" y="'+
   (base-height).toFixed(1)+'" width="'+barWidth.toFixed(1)+
   '" height="'+height.toFixed(1)+'"><title>'+entry.day+': '+
   entry.count+' authorized session(s)</title></rect>';
 }).join('');
 return '<svg class="tt-cal-trend" viewBox="0 0 670 200" role="img" aria-label="Daily authorized attendance trend">'+
  '<line x1="0" x2="'+width+'" y1="'+base+'" y2="'+base+'" class="tt-cal-baseline"/>'+
  bars+'</svg>';
};
const dateText=day=>new Intl.DateTimeFormat('en-PH',{
 timeZone:'UTC',weekday:'short',month:'short',day:'numeric'
}).format(new Date(day+'T00:00:00Z'));
const recordDetails=entry=>'<section class="tt-cal-selected"><h4>Attendance for '+
 esc(dateText(entry.day))+'</h4>'+
 (entry.records.length?'<div class="tt-cal-attendees">'+entry.records.map(row=>
   '<div class="tt-cal-attendee"><div><strong>'+esc(row.name||'Signed member')+
   '</strong><small>'+esc(row.department||'Unassigned')+' · '+
   esc(row.location||'Unspecified')+'</small></div><div><span>'+
   esc(phtTime(row.clockIn))+'</span><small>'+esc(row.status||'Unknown')+
   ' · '+esc(row.classification||'Unknown')+'</small></div></div>'
  ).join('')+'</div>':
  '<p>No authorized attendance records on this date.</p>')+'</section>';
export function renderTimeTrackerCalendar({
 records=[],scope='OWN_ATTENDANCE_ONLY',month='',selectedDay='',now=new Date(),busy=false
}={}){
 const today=manilaDay(now);
 const requested=validMonth(month)?month:today.slice(0,7);
 const data=timeTrackerCalendarData(records,requested,now);
 const year=Number(requested.slice(0,4)),index=Number(requested.slice(5))-1;
 const date=new Date(Date.UTC(year,index,1));
 const monthName=new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(date);
 const offset=date.getUTCDay(),cells=Math.ceil((offset+data.days)/7)*7;
 const holidays=new Map(data.holidays.map(h=>[h.day,h]));
 // In the current month, look ahead across years (late December shows New Year's Day).
 const nextHoliday=today.slice(0,7)===requested?PH_HOLIDAYS.find(holiday=>holiday.day>today&&holiday.type!=='working'):
  data.holidays.find(holiday=>holiday.day>today);
 const holidayDaysRemaining=nextHoliday?
  (Date.parse(nextHoliday.day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000:null;
 const todayMonth=today.slice(0,7)===requested;
 const selected=data.entries.find(e=>e.day===selectedDay);
 const counts=data.entries.map(e=>e.count);
 const max=Math.max(1,...counts);
 const scopeText=scope==='AUTHORIZED_WORKSPACE_TEAM'?
  'Authorized workspace team':'Your authorized sessions';
 const cards=[
  ['Clock-ins',data.sessions],['Avg / active day',data.averagePerActiveDay.toFixed(1)],
  ['Peak',data.peak],['Day coverage',data.coverage===null?'—':data.coverage+'%']
 ];
 let grid='';
 for(let slot=0;slot<cells;slot++){
  const number=slot-offset+1;
  const entry=number>=1&&number<=data.days?data.entries[number-1]:null;
  if(!entry){grid+='<div class="tt-cal-day tt-cal-outside" aria-hidden="true"></div>';continue;}
  const holiday=holidays.get(entry.day);
  const isToday=today===entry.day;
  const intensity=entry.count>=max&&entry.count>0?'tt-cal-high':
   entry.count>0?'tt-cal-has-records':'';
  grid+='<button class="tt-cal-day '+intensity+
   (holiday?' tt-cal-holiday-'+holiday.type:'')+
   (isToday?' tt-cal-today':'')+
   (selectedDay===entry.day?' tt-cal-selected-day':'')+
   '" type="button" data-action="tt-calendar-day" data-day="'+entry.day+
   '" aria-pressed="'+(selectedDay===entry.day)+'" aria-label="'+
   esc(dateText(entry.day))+': '+entry.count+' authorized sessions'+
   (holiday?', '+holiday.name:'')+'">'+
   '<span class="tt-cal-day-number">'+number+'</span>'+
   (isToday?'<span class="tt-cal-now">TODAY</span>':'')+
   (entry.count?'<strong class="tt-cal-count">'+entry.count+'</strong>'+
    '<small>'+entry.people+' emp</small>':'')+
   (holiday?'<span class="tt-cal-holiday-label">'+esc(holiday.name)+'</span>':'')+
   '</button>';
 }
 return '<section class="tt-calendar tt-calendar-command" aria-label="TimeTracker monthly attendance calendar">'+
  '<header class="tt-cal-header tt-cal-command-hero" aria-label="Authorized attendance calendar intelligence">'+
   '<div class="tt-cal-graphics" aria-hidden="true">'+
    '<div class="tt-pixi-backdrop" data-pixi="fallback"></div>'+
    '<span class="tt-cal-orbit tt-cal-orbit-outer"></span>'+
    '<span class="tt-cal-orbit tt-cal-orbit-inner"></span>'+
   '</div>'+
   '<div class="tt-cal-hero-content">'+
    '<span class="tt-cal-hero-eyebrow"><span class="tt-cal-hero-signal" aria-hidden="true"></span>'+
     'APSYNTRA / WORKFORCE CALENDAR</span>'+
    '<h3>Attendance Calendar</h3>'+
    '<p>Authorized attendance, daily activity and verified Philippine holidays</p>'+
    '<span class="tt-cal-hero-scope">Read-only · '+esc(scopeText)+'</span>'+
    '<span class="tt-cal-hero-month">'+esc(monthName)+' '+year+'</span>'+
   '</div>'+
   '<div class="tt-cal-hero-telemetry" aria-label="Authorized monthly attendance snapshot">'+
    '<span class="tt-cal-telemetry-caption">SIGNED MONTHLY SNAPSHOT</span>'+
    '<div class="tt-cal-telemetry-primary"><strong>'+data.sessions+
     '</strong><span>Authorized clock-ins<br>this month</span></div>'+
    '<div class="tt-cal-telemetry-grid">'+
     '<div><strong>'+data.activeDays+'</strong><span>Active days</span></div>'+
     '<div><strong>'+data.peak+'</strong><span>Peak day</span></div>'+
     '<div><strong>'+(data.coverage===null?'—':data.coverage+'%')+
      '</strong><span>Day coverage</span></div>'+
    '</div>'+
    '<button class="secondary tt-cal-hero-refresh" type="button" data-action="tt-refresh"'+
     (busy?' disabled':'')+'>Refresh authorized calendar</button>'+
   '</div>'+
  '</header>'+
  '<div class="tt-cal-navigate"><div><small>NAVIGATE</small>'+
   '<div><button type="button" data-action="tt-calendar-prev"'+
   (requested==='2000-01'?' disabled':'')+' aria-label="Previous month">‹</button>'+
   '<strong>'+monthName+' <span>'+year+'</span></strong>'+
   '<button type="button" data-action="tt-calendar-next"'+
   (requested==='2100-12'?' disabled':'')+' aria-label="Next month">›</button>'+
   '<button type="button" data-action="tt-calendar-today">Today</button></div></div>'+
   '<p>'+esc(todayMonth?'Current month':'Viewing '+requested)+
   ' · '+data.sessions+' authorized session(s)</p></div>'+
  '<div class="tt-cal-kpis">'+cards.map(([label,value])=>
   '<div><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></div>'
  ).join('')+'</div>'+
  '<p class="tt-cal-metric-note">Coverage = days with attendance ÷ elapsed calendar days '+
   '(or all days for past months). Peak = most clock-ins on a date.</p>'+
  heading('ANALYTICS',monthName+' '+year)+
  '<div class="tt-cal-analytics"><section class="tt-cal-panel"><h4>Daily Attendance Trend</h4>'+
   '<p>Recorded clock-ins by date, including earlier sessions</p>'+
   lineChart({...data,now})+'</section>'+
   '<section class="tt-cal-panel"><h4>Avg Attendance by Day of Week</h4>'+
   '<p>Average authorized sessions per elapsed weekday</p>'+
   horizontalBars(data.byWeekday)+'</section></div>'+
  heading('ATTENDANCE CALENDAR',monthName+' '+year)+
  '<section class="tt-cal-panel tt-cal-month">'+
   '<div class="tt-cal-weekdays">'+weekdayLabels.map(name=>
    '<span>'+name+'</span>').join('')+'</div>'+
   '<div class="tt-cal-grid">'+grid+'</div>'+
   '<p class="tt-cal-heatmap-note">Attendance intensity: low – high ('+data.peak+
   ' max sessions). Select a date to view authorized employee sessions.</p></section>'+
  (selected?recordDetails(selected):'')+
  '<div class="tt-cal-legend"><span>● Regular holiday</span>'+
   '<span>● Special non-working</span><span>● Special working</span>'+
   '<span>● Today</span><span>● Weekend</span></div>'+
  (nextHoliday?'<section class="tt-cal-upcoming"><div><small>UPCOMING NATIONAL HOLIDAY</small>'+
   '<strong>'+esc(nextHoliday.name)+'</strong><span>'+esc(dateText(nextHoliday.day))+'</span></div>'+
   '<b>In '+holidayDaysRemaining+' day'+(holidayDaysRemaining===1?'':'s')+'</b></section>':'')+
  heading('HOLIDAYS THIS MONTH',data.holidays.length+
   ' verified national date(s)')+
  '<section class="tt-cal-panel tt-cal-holiday-list">'+
   (data.holidays.length?data.holidays.map(holiday=>
    '<div><span class="tt-cal-holiday-type tt-cal-type-'+holiday.type+'">'+
    (holiday.type==='regular'?'REG':holiday.type==='working'?'WORK':'SPL')+
    '</span><strong>'+esc(holiday.name)+'</strong>'+
    '<time datetime="'+holiday.day+'">'+esc(dateText(holiday.day))+
    '</time></div>').join(''):
    '<p>No verified national holiday entries for this month.</p>')+
   '<p class="tt-cal-source">'+(TT_HOLIDAY_SOURCES[year]?
    year+' national dates.'+(year===2027?' Eid’l Fitr and Eid’l Adha are regular holidays proclaimed separately once their dates are set.':'')+
    ' Additional or later proclamations may change the list.':
    'National holiday dates for this year have not been verified; no dates are inferred.')+
   (TT_HOLIDAY_SOURCES[year]?' <a href="'+TT_HOLIDAY_SOURCES[year].url+'" target="_blank" rel="noopener noreferrer">'+
   TT_HOLIDAY_SOURCES[year].label+'</a>.':'')+' Holidays do not establish payroll entitlements.</p>'+
  '</section></section>';
}
