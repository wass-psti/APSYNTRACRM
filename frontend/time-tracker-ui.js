import {timeTrackerNavigationSections} from './apps/TimeTracker/time-tracker-section-navigation.js';
import {isTimeTrackerHomeNoteRequired,timeTrackerWorkNoteRule} from './time-tracker-offsite-note.js';
import {formatTimeTrackerDurationMs} from './time-tracker-duration-format.js';
import {formatTimeTrackerDateTime} from './time-tracker-time-format.js';
/** Native TimeTracker UI. Screen language adapted from the supplied Clock-tab reference.
 * Existing CRM shell, central identity, module access, and PostgreSQL data remain authoritative.
 */
import {
 TT_LOCATIONS,creditedAttendanceMs,filterMyAttendancePeriod,
 TT_LIVE_ATTENDANCE_WRITES_ACCEPTED,TT_POLICY,timeTrackerAdminRecordedToday
} from './time-tracker-native.js?v=cp-platform-auto-refresh-01b6-20261216-cp-tt-ot-performance-01a-cp-tt-clockout-confirm-01-20261217-cp-tt-field-location-01-log-leave-01-20261223-cp-tt-ot-snapshot-perf-01-20261225-cp-tt-ot-row-menu-01-20261229-cp-crm-db-query-01a-cp-tt-teams-source-04-dir-07';
import {timeTrackerManilaDay} from './time-tracker-policy.js';
import {formatTimeTrackerAutoClockoutTime,isTimeTrackerAutoClockoutAccount} from './time-tracker-auto-clockout.js';
import {paidStartCreditedMs,TT_SHIFT_CHANGE_MARK} from './apps/TimeTracker/time-tracker-policy.js';
import {timeTrackerArrivalCutoffMinutes} from './apps/TimeTracker/time-tracker-late-policy.js';
import {clockOutConfirmPrompt} from './apps/TimeTracker/time-tracker-clockout-confirm.js';
import {renderTimeTrackerHolidayManager} from './apps/TimeTracker/time-tracker-holidays.js';
import {renderTimeTrackerOverview,projectTimeTrackerOverview,mergeTimeTrackerOjtOverview} from './time-tracker-overview.js';
import {renderTimeTrackerLog,timeTrackerLogRowsForSnapshot,timeTrackerLogRowsWithLeave} from './time-tracker-log.js?v=cp-tt-log-row-undefined-01-20261226-cp-tt-ot-row-menu-01-20261229-cp-crm-db-query-01a-dir-07';
import {renderTimeTrackerReports} from './time-tracker-reports.js';
import {renderTimeTrackerCalendar} from './time-tracker-calendar.js?v=cp-tt-holidays-2027-44-20261217';
import {ojtClosureLabel,timeTrackerOjtArrival} from './apps/TimeTracker/time-tracker-ojt.js';
import {renderTimeTrackerOvertime,timeTrackerOtDurationLabel} from './time-tracker-overtime.js?v=cp-tt-ot-row-menu-01-20261229';
import {renderTimeTrackerMyHours} from './time-tracker-my-hours.js';
import {renderTimeTrackerTeam} from './time-tracker-team.js';
import {renderTimeTrackerEmployees,canViewTimeTrackerEmployees} from './time-tracker-application.js';
import {renderTimeTrackerMonitor} from './time-tracker-monitor.js';
import {renderTimeTrackerGps} from './time-tracker-gps.js';
import {renderReferenceOverview,renderReferenceReports,renderReferenceCalendar,renderReferenceHours,renderReferenceMonitor,refreshReferenceReportSearch} from './time-tracker-reference-pages.js?v=cp-tt-holidays-2027-44-20261217-cp-tt-log-row-undefined-01-20261226-cp-crm-interaction-perf-01b-cp-tt-ot-row-menu-01-20261229-cp-crm-db-query-01a-dir-07-cp-tt-brand-02';

export {refreshReferenceReportSearch};

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const date=v=>v&&Number.isFinite(Date.parse(v))?
 formatTimeTrackerDateTime(v):'—';
const hrs=formatTimeTrackerDurationMs;
const sectionMeta=Object.freeze({
 overview:['Overview','Daily attendance activity and operational summary.'],
 clock:['Clock','Start or end your attendance session using the existing clock workflow.'],
 employees:['Employees','View active users with registered TimeTracker access in this workspace.'],
 log:['Attendance Log','Review attendance history and available attendance evidence.'],
 reports:['Reports','Review attendance summaries and export the available records.'],
 calendar:['Calendar','Review attendance across the Philippine calendar.'],
 ot:['Overtime','Review overtime requests and their current workflow state.'],
 hours:['My Hours','Track credited attendance hours across your work week and month.'],
 team:['Team','Review the available team directory and attendance context.'],
 monitor:['Monitor','Inspect TimeTracker service and synchronization status.'],
 gps:['GPS','Review permitted attendance location activity.']
});
const TT_PAGE_TITLES=Object.freeze({
 overview:'Overview',employees:'Employees',log:'Attendance Log',ot:'Overtime',leave:'Leave Manager',
 reports:'Reports',calendar:'Calendar',hours:'My Hours',monitor:'Monitor',team:'Team',gps:'GPS'
});
/** One line under each page banner title (replaces each view's own small description). */
const TT_PAGE_DESCRIPTIONS=Object.freeze({
 overview:'Today’s attendance at a glance.',
 employees:'Active employees registered for TimeTracker in this workspace.',
 log:'Review attendance history and attendance evidence.',
 ot:'Review and file overtime requests.',
 leave:'File, review and track leave requests.',
 reports:'Review attendance and hours worked.',
 calendar:'Attendance, approved overtime and verified holidays.',
 hours:'Your time and attendance this week.',
 team:'Review the team directory and attendance context.',
 monitor:'API health and operational diagnostics · on demand, no recurring telemetry.',
 gps:'Locations come only from recorded clock-in and clock-out events.'
});
/** Decorative banner art: replaceable static SVGs in frontend/assets/tt-banners/
 * (waves.svg + one icon card per page). Plain <img>: cached, decoded off the main
 * thread, fixed size so nothing shifts while loading. */
const TT_BANNER_ART='./frontend/assets/tt-banners/';
const TT_BANNER_ICONS=new Set(['overview','clock','employees','log','ot','leave','reports','calendar','hours','team','monitor','gps']);
function bannerArt(view){
 return '<img class="tt-page-banner-waves" src="'+TT_BANNER_ART+'waves.svg" alt="" aria-hidden="true" width="1000" height="140" decoding="async" draggable="false">'+
  (TT_BANNER_ICONS.has(view)?'<img class="tt-page-banner-icon" src="'+TT_BANNER_ART+view+'.svg" alt="" aria-hidden="true" width="120" height="100" decoding="async" draggable="false">':'');
}
/** Full-width page banner: centered title and description over static SVG art. */
function pageBanner(view,title){
 const description=TT_PAGE_DESCRIPTIONS[view]||'';
 return '<header class="tt-page-banner" data-tt-banner="'+esc(view)+'">'+bannerArt(view)+
  '<h2 class="tt-page-title" data-tt-page-title>'+esc(title)+'</h2>'+
  (description?'<p class="tt-page-subtitle">'+esc(description)+'</p>':'')+'</header>';
}
const select=(id,values,placeholder,selected='')=>
 '<select id="'+id+'" name="'+id+'" required>'+
 '<option value="">'+esc(placeholder)+'</option>'+
 values.map(s=>'<option value="'+esc(s)+'"'+(s===selected?' selected':'')+'>'+esc(s)+'</option>').join('')+
 '</select>';

export function timeTrackerClockParts(at=new Date()){
 const time=new Date(at);
 if(!Number.isFinite(time.getTime()))throw new Error('Invalid clock date');
 // Philippine Time is UTC+08:00; never depend on the device/CI timezone.
 const ph=new Date(time.getTime()+8*60*60*1000);
 const hour=ph.getUTCHours();
 return {
  greeting:hour<12?'Good morning,':hour<17?'Good afternoon,':'Good evening,',
  day:time.toLocaleDateString('en-US',{
   timeZone:'Asia/Manila',weekday:'long',month:'long',day:'numeric'
  }),
  hours:String(hour%12||12).padStart(2,'0'),
  minutes:String(ph.getUTCMinutes()).padStart(2,'0'),
  seconds:String(ph.getUTCSeconds()).padStart(2,'0'),
  period:hour>=12?'PM':'AM'
 };
}

/** Goal progress uses the same PHT lunch policy as attendance totals. */
function normalizedGoalMs(value,signedPolicy=false){
 const min=signedPolicy?1:TT_POLICY.requiredWorkMs;
 const max=(signedPolicy?29:15)*3600000;
 return Number.isFinite(value)&&value>=min&&value<=max?value:TT_POLICY.requiredWorkMs;
}
/** Signed OJT credit starts at the effective paid shift and stops at the scheduled cutoff. */
export function timeTrackerOjtLiveCredit(policy,at=new Date()){
 if(!policy)return null;
 const start=Date.parse(policy.shiftCreditStart),end=Date.parse(policy.scheduledCutoff),now=new Date(at).getTime();
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(now)||end<start)return null;
 return creditedAttendanceMs(start,Math.min(now,end));
}
const clockPolicyFromData=dataset=>dataset?.ttCreditStart&&dataset?.ttCreditCutoff?{shiftCreditStart:dataset.ttCreditStart,scheduledCutoff:dataset.ttCreditCutoff}:null;
const clockPolicyAttrs=policy=>policy?' data-tt-credit-start="'+esc(policy.shiftCreditStart)+'" data-tt-credit-cutoff="'+esc(policy.scheduledCutoff)+'"':'';
function timeTrackerGoalLabel(targetWorkMs,signedPolicy=false){
 const minutes=Math.round(normalizedGoalMs(targetWorkMs,signedPolicy)/60000);
 const hours=Math.floor(minutes/60),remainder=minutes%60;
 return remainder?hours+'h '+remainder+'m goal':hours+'h goal';
}
export function timeTrackerSessionElapsed(clockIn,at=new Date(),targetWorkMs=TT_POLICY.requiredWorkMs,policy=null,paidStart=clockIn){
 const start=Date.parse(clockIn);
 const now=new Date(at).getTime();
 if(!Number.isFinite(start)||!Number.isFinite(now))return {label:'00:00:00',progress:0};
 // Session duration is wall time. Credited work pauses at lunch, but a label
 // saying "Elapsed this session" must continue advancing through that break.
 const elapsed=Math.max(0,now-start);
 const credited=timeTrackerOjtLiveCredit(policy,at)??paidStartCreditedMs(paidStart,at);
 return {
  label:formatTimeTrackerDurationMs(elapsed),
  progress:Math.min(1,credited/normalizedGoalMs(targetWorkMs,!!policy))
 };
}

export function timeTrackerGoalRemaining(clockIn,at,targetWorkMs=TT_POLICY.requiredWorkMs,policy=null){
 const goal=normalizedGoalMs(targetWorkMs,!!policy);
 const credited=timeTrackerOjtLiveCredit(policy,at)??paidStartCreditedMs(clockIn,at);
 const minutes=Math.ceil(Math.max(0,goal-credited)/60000);
 return minutes?Math.floor(minutes/60)+'h '+minutes%60+'m to goal':timeTrackerGoalLabel(goal,!!policy)+' reached';
}

/** Change a text node in place instead of replacing the element's children. */
function updateClockText(node,value){
 if(!node)return false;
 const next=String(value??'');
 if(node.textContent===next)return false;
 if(node.childNodes?.length===1&&node.firstChild?.nodeType===3)
  node.firstChild.nodeValue=next;
 else node.textContent=next;
 return true;
}

/** Synchronize the clock and elapsed-time ring without rerendering or refetching. */
export function syncTimeTrackerClock(root,at=new Date()){
 const hours=root?.querySelector?.('#tt-clock-hours');
 if(!hours)return false;
 const parts=timeTrackerClockParts(at);
 const nodes={
  'tt-clock-greeting':parts.greeting,'tt-clock-date':parts.day,
  'tt-clock-hours':parts.hours,'tt-clock-minutes':parts.minutes,
  'tt-clock-seconds':parts.seconds,'tt-clock-period':parts.period
 };
 for(const [id,value] of Object.entries(nodes)){
  const node=root.querySelector('#'+id);
  if(node)updateClockText(node,value);
 }
 const welcome=root.querySelector('[data-tt-welcome-greeting]');
 if(welcome)updateClockText(welcome,parts.greeting);
 const elapsed=root.querySelector('#tt-session-elapsed');
 if(elapsed?.dataset?.clockIn){
  const target=Number(elapsed.dataset.goalTargetMs);
  const session=timeTrackerSessionElapsed(elapsed.dataset.clockIn,at,target,clockPolicyFromData(elapsed.dataset),elapsed.dataset.paidStart);
  updateClockText(elapsed,session.label);
  const progress=root.querySelector('#tt-session-progress');
  const dashOffset=String((339.292*(1-session.progress)).toFixed(3));
  if(progress&&progress.getAttribute?.('stroke-dashoffset')!==dashOffset)
   progress.setAttribute('stroke-dashoffset',dashOffset);
 }
 const total=root.querySelector('[data-tt-live-total]');
 if(total?.dataset?.ttLiveTotal){
  const value=total.querySelector('strong');
  if(value)updateClockText(value,hrs(Number(total.dataset.creditedBase||0)+(timeTrackerOjtLiveCredit(clockPolicyFromData(total.dataset),at)??paidStartCreditedMs(total.dataset.ttLiveTotal,at))));
 }
 const goal=root.querySelector('[data-tt-goal-remaining]');
 if(goal?.dataset?.ttGoalRemaining){
  updateClockText(goal,timeTrackerGoalRemaining(goal.dataset.ttGoalRemaining,at,
   Number(goal.dataset.ttGoalTargetMs),clockPolicyFromData(goal.dataset)));
 }
 const countdown=root?.querySelector?.('[data-tt-auto-clockout-countdown]');
 if(countdown?.dataset?.deadline){
  const remaining=Math.max(0,Date.parse(countdown.dataset.deadline)-new Date(at).getTime());
  const seconds=Math.floor(remaining/1000);
  const hours=Math.floor(seconds/3600),minutes=Math.floor((seconds%3600)/60),rest=seconds%60;
  const label=remaining<=0?'Due now':String(hours).padStart(2,'0')+':'+String(minutes).padStart(2,'0')+':'+String(rest).padStart(2,'0');
  updateClockText(countdown,label);
 }
 return true;
}

export function ownAttendanceCsv(records){
 const rows=[['Clock In','Clock Out','Location','Department','Classification','Status','Credited Hours']];
 const safe=v=>'"'+String(v??'').replaceAll('"','""').replace(/^[=+@\-\t\r]/,"' $&")+'"';
 for(const r of records||[])rows.push([
  formatTimeTrackerDateTime(r.clockIn),r.clockOut?formatTimeTrackerDateTime(r.clockOut):'',r.location,r.department,r.classification,r.status,
  r.creditedMs===null?'':hrs(r.creditedMs)
 ]);
 return '\uFEFF'+rows.map(row=>row.map(safe).join(',')) .join('\r\n')+'\r\n';
}

function navigation(view,busy,bootstrapEligible=false,gpsEligible=false,employeesEligible=false,leaveEligible=false){
 return '<nav class="tt-navigation fm1-tabs" aria-label="TimeTracker sections">'+
  '<div class="tt-navigation-scroll" role="tablist" aria-label="TimeTracker views">'+
  timeTrackerNavigationSections({team:bootstrapEligible,gps:gpsEligible,employees:employeesEligible,leave:leaveEligible}).map(([key,label])=>
   '<button type="button" role="tab" class="tt-nav-tab fm1-tab'+(view===key?' is-current is-active':'')+
   '" aria-selected="'+(view===key)+'" data-action="tt-tab" data-target="'+key+'"'+
   (busy?' disabled aria-disabled="true"':'')+
   '>'+esc(label)+'</button>'
  ).join('')+'</div></nav>';
}
/** The authorized TimeTracker tabs stay permanently in the application content,
 * centered above every TimeTracker page, so users can always switch views.
 * They are never relocated into (or hidden behind) the sidebar.
 */
// Load only the same-origin font when the standalone reference Clock is mounted.
let referenceFont;
function loadTimeTrackerReferenceFont(documentRef){
 if(!documentRef?.fonts||typeof FontFace==='undefined')return;
 if(referenceFont)return;
 const url=new URL('./assets/fonts/Montserrat-SemiBold.woff2',import.meta.url);
 referenceFont=new FontFace('Montserrat','url("'+url.href+'")',{weight:'600',style:'normal',display:'swap'});
 documentRef.fonts.add(referenceFont);
 referenceFont.load().catch(()=>{documentRef.fonts.delete(referenceFont);referenceFont=null;});
}
export function syncTimeTrackerSidebar(shell,{enabled=false,expanded=false,fresh=false}={}){
 const sidebar=shell.querySelector('.aps-sidebar');
 const application=shell.querySelector('.main-content .tt-application');
 if(enabled&&application?.hasAttribute?.('data-tt-reference-shell'))loadTimeTrackerReferenceFont(shell.ownerDocument);
 const parent=sidebar?.querySelector('a.nav-link[href="#/time-tracker"]');
 const previous=sidebar?.querySelector('.tt-navigation');
 if(fresh)previous?.remove();
 const nav=application?.querySelector('.tt-navigation')||(!fresh?previous:null);
 // `mounted` now only selects the desktop reference-shell styling.
 const mounted=Boolean(enabled&&expanded&&parent&&application&&nav);
 // Retire the former sidebar submenu disclosure on the TimeTracker link.
 for(const attr of ['aria-expanded','aria-controls','role','data-action'])parent?.removeAttribute(attr);
 if(nav){
  if(nav.hidden)nav.hidden=false;
  nav.removeAttribute?.('id');
  nav.querySelector('[role="tablist"]')?.removeAttribute('aria-orientation');
 }
 if(nav&&application&&sidebar?.contains(nav)){
  // Return tabs left in the sidebar by an earlier shell to the content area.
  const header=application.querySelector('.tt-app-header');
  if(header)header.after(nav);
  else application.prepend(nav);
 }else if(!application)previous?.remove();
 shell.classList.toggle('tt-sidebar-mounted',mounted);
 // Attendance Log controls belong to its content; keep the global topbar uniform.
 const breadcrumb=shell.querySelector('.breadcrumb');
 const old=breadcrumb?.querySelector('.tt-section-crumb');
 const label=enabled?nav?.querySelector('[aria-selected="true"]')?.textContent:'';
 if(label&&breadcrumb){
  const item=old||breadcrumb.ownerDocument.createElement('span');
  if(item.className!=='tt-section-crumb')item.className='tt-section-crumb';
  if(item.textContent!=='› '+label)item.textContent='› '+label;
  // Keep the compact Application / Role Configuration switch last in the crumb.
  const roleTabs=old?null:breadcrumb.querySelector('.application-role-tabs');
  if(roleTabs)roleTabs.before(item);else if(!old)breadcrumb.append(item);
 }else old?.remove();
 return mounted;
}

function head(access,busy=false,view='clock',timedOut=false){
 const role=access?.moduleRole||'';
 const roleLabel=role==='System Admin'?'System admin':role||(busy?'Checking signed access…':timedOut?'Attendance temporarily unavailable':'Signed access required');
 const initials=role?role.trim().split(/\s+/).slice(0,2).map(word=>word.charAt(0).toUpperCase()).join(''):'—';
 const icon=body=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+body+'</svg>';
 const clock=icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
 const refresh=icon('<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 8a7 7 0 0 1 11.6-2L20 12M4 12l2.3 6A7 7 0 0 0 18 16"/>');
 const calendar=icon('<rect x="3" y="5" width="15" height="15" rx="2"/><path d="M7 3v4m7-4v4M3 10h15"/><circle cx="18" cy="17" r="5"/><path d="M18 14.5V17l1.5 1"/>');
 const chevron=icon('<path d="m7 10 5 5 5-5"/>');
 return '<header class="tt-app-header fm1-app-header">'+
  '<div class="tt-pixi-backdrop" aria-hidden="true" data-pixi="fallback"></div>'+
  '<div class="tt-app-brand"><span class="tt-brand-icon" aria-hidden="true">'+clock+'</span>'+
   '<div><span class="fm1-eyebrow">APSYNTRA CRM · ATTENDANCE OPERATIONS</span>'+
    '<h1>TimeTracker <span>Attendance</span></h1>'+
    '<p>Attendance, scheduling and team management</p></div></div>'+
  '<div class="tt-header-actions fm1-header-status">'+
   '<div class="tt-header-utilities">'+
   (view==='clock'?'<button type="button" class="tt-header-refresh" data-action="tt-refresh"'+
    (busy?' disabled':'')+' aria-label="Refresh TimeTracker attendance" title="Refresh attendance">'+refresh+'</button>':'')+
   '<button type="button" class="tt-header-link" data-action="tt-tab" data-target="hours"'+
    (busy?' disabled':'')+'>'+calendar+'<span>My hours</span><span class="tt-header-chevron" aria-hidden="true">'+chevron+'</span></button></div>'+
   '<span class="tt-header-identity" title="Existing centralized TimeTracker role">'+
    '<span class="tt-header-avatar" aria-hidden="true">'+esc(initials)+'</span>'+
    '<span class="tt-header-role">'+esc(roleLabel)+'</span></span>'+
  '</div></header>';
}
function applicationHeading(view,busy,adminEligible=false,adminFullAccess=false){
 const [title,defaultDescription]=sectionMeta[view]||sectionMeta.clock;
 const description=view==='log'?(adminEligible?(adminFullAccess?'Authorized attendance history and record management.':'Authorized attendance history and time corrections.'):'Read-only history of authorized sessions, today and earlier.'):defaultDescription;
 return '<div class="fm1-page-heading tt-application-heading"><div>'+
  '<span class="fm1-eyebrow">TIMEKEEPING WORKSPACE</span><h2>'+esc(title)+'</h2>'+
  '<p>'+esc(description)+'</p></div>'+
  '<button type="button" class="fm1-quiet-button tt-refresh-button" data-action="tt-refresh"'+
  (busy?' disabled':'')+(view==='log'?' aria-label="Refresh attendance" title="Refresh attendance"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 8a7 7 0 0 1 11.6-2L20 12M4 12l2.3 6A7 7 0 0 0 18 16"/></svg>':'>↻ Refresh')+'</button></div>';
}
function applicationFooter(){
 return '<footer class="fm1-app-footer tt-application-footer"><span>APSYNTRA CRM · TimeTracker Attendance</span>'+
  '<span>Asia/Manila (UTC+8) · Existing attendance records</span></footer>';
}
function notifications(verified,writeReady=false,busy=false){
 return '<div class="tt-notices" role="status">'+
  (writeReady?'<span class="tt-notice tt-notice-neutral">✓ &nbsp; Signed Clock writes active</span>':
  '<span class="tt-notice '+(busy?'tt-notice-neutral':'tt-notice-warning')+'">'+
  (busy?'◷ &nbsp; Verifying Clock access…':'⚠ &nbsp; Clock actions pending backend acceptance')+'</span>')+
  (verified?'<span class="tt-notice tt-notice-neutral">ⓘ &nbsp; Signed workspace verified</span>':'')+
  '</div>';
}
function heading(title,desc){
 return '<div class="tt-subview-head"><div><h3>'+esc(title)+'</h3><p>'+
  esc(desc)+'</p></div></div>';
}
/** Text under "Start regular shift": the employee's usual late time. */
function regularShiftHint(userId,policy){
 const cutoff=timeTrackerArrivalCutoffMinutes('cloud:'+String(userId||''),policy);
 if(cutoff===null)return 'Your usual flexible hours. Cancels today\u2019s change.';
 const h=Math.floor(cutoff/60),m=cutoff%60;
 return 'Late after '+(h%12||12)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM')+' as usual. Cancels today\u2019s change.';
}
function creditStart(result,row){
 const expected=result.access?.shiftChanges?.get(result.access.userId+'|'+timeTrackerManilaDay(row.clockIn));
 if(!expected)return row.clockIn;
 // CP-TT-CHANGE-SHIFT-02: marked so live credit uses the changed-shift break hour.
 return new Date(Math.max(Date.parse(expected),Date.parse(row.clockIn))).toISOString()+TT_SHIFT_CHANGE_MARK;
}
/** Shown during a session while the clock-out policy is on. */
export const TT_SELF_CLOCK_OUT_NOTE='Clock out yourself when you finish. If you forget, your shift still closes on time, but you must clock out before your next session.';
export function timeTrackerClockModel(result,busy,now,clockPending=false,clockPendingAction='clock-out',locationPreference='',{
 success='',clockCorrectionNotice='',geoPromptVisible=false,geoPermission='unknown',geoMessage='',clockStage='idle',workPlanDraft='',displayName='',referenceShell=false,gpsDiagnosticsAvailable=false,ojtMode=false
}={}){
 const {access,records,active}=result;
 const autoClockoutPending=!!active&&!ojtMode&&
  isTimeTrackerAutoClockoutAccount(access?.email)&&
  result.autoClockout?.recordId===active.id&&result.autoClockout?.status==='PENDING_GPS';
 const writeReady=ojtMode||(TT_LIVE_ATTENDANCE_WRITES_ACCEPTED&&access?.attendanceWritesAccepted===true);
 const t=timeTrackerClockParts(now);
 const today=timeTrackerManilaDay(now);
 const todayRows=records.filter(r=>timeTrackerManilaDay(r.clockIn)===today);
 const credited=todayRows.reduce((sum,r)=>sum+(r.creditedMs===null?
  (timeTrackerOjtLiveCredit(ojtMode?r.shiftPolicy:null,now)??paidStartCreditedMs(creditStart(result,r),now)):r.creditedMs||0),0);
 // Designated accounts complete legacy automatic-closure confirmations on module entry.
 const autoClockoutConfirmPending=!active&&!ojtMode&&
  isTimeTrackerAutoClockoutAccount(access?.email)&&
  typeof result.clockOutConfirm?.pending?.recordId==='string';
 // Other accounts retain the existing manual clock-out confirmation.
 const clockOutDue=!active&&!ojtMode&&!clockPending&&!autoClockoutConfirmPending?
  clockOutConfirmPrompt(result.clockOutConfirm?.pending,now):null;
 const status=autoClockoutPending||autoClockoutConfirmPending?'Automatic clock-out pending':
  active?'Active':clockOutDue?'Clock-out needed':'Not clocked in';
 // HR or a System Admin already logged today on this employee's behalf.
 const adminLogged=!active&&!ojtMode?timeTrackerAdminRecordedToday(records,now):null;
 const locationEnabled=geoPermission==='granted';
 const geoWarning=geoPermission==='denied'||geoPermission==='unavailable';
 const automaticGps=clockStage==='auto-location'||clockStage==='auto-saving';
 const selfClockOut=result.clockOutConfirm?.enabled===true&&!ojtMode&&!autoClockoutPending&&!autoClockoutConfirmPending;
 const geoTitle=clockStage==='auto-location'?'Getting GPS for automatic clock-out…':
  clockStage==='auto-saving'?'Completing automatic clock-out…':
  clockStage==='location'?'Getting GPS for this attendance action…':
  locationEnabled?'Location captured for this action':
  geoPermission==='denied'?'Location permission blocked':
  geoPermission==='unavailable'?'GPS unavailable':'Location could not be verified';
 const geoDescription=automaticGps?geoMessage||'The scheduled clock-out is pending until a fresh foreground GPS fix is captured.':
  clockStage==='location'?
  (clockOutDue?'Location is requested because you pressed Clock out.':'Location is requested because you pressed Start Session or End Session.'):
  geoMessage||(locationEnabled?
  'A fresh GPS fix was captured for this attendance attempt.':
  geoPermission==='denied'?
  'Allow Location for this site in your browser settings and enable device Location Services, then press Start Session or End Session again.':
  geoPermission==='unavailable'?
  'Enable device Location Services and check connectivity, then press Start Session or End Session again.':
  'Please press Start Session or End Session to request a fresh location fix.');
 const employeeDepartment=access?.employeeDepartment||null;
 const location=TT_LOCATIONS.includes(locationPreference)?locationPreference:'Office-Base Duty';
 // CP-TT-FIELD-LOCATION-01: one rule decides the note for every work location.
 // An OJT intern has no account exemption, so the rule is read without identity.
 const noteRule=ojtMode?timeTrackerWorkNoteRule(location):
  timeTrackerWorkNoteRule(location,access?.email,access?.userId);
 const activeNoteRule=ojtMode?timeTrackerWorkNoteRule(active?.location):
  timeTrackerWorkNoteRule(active?.location,access?.email,access?.userId);
 const requireHomeNote=noteRule.required;
 // Exempt employees have no Home note field, whether starting or ending a session.
 const showHomeNote=noteRule.visible;
 const showActiveHomeNote=activeNoteRule.visible&&!!active;
 const autoClockout=active&&result.autoClockout?.recordId===active.id?result.autoClockout:null;
 const overtimeCutoff=autoClockout?.overtimeCutoffAt;
 const signedPolicy=ojtMode?active?.shiftPolicy:null;
 const cutoffWorkMs=signedPolicy?.scheduledTotalMs??(overtimeCutoff?paidStartCreditedMs(creditStart(result,active),overtimeCutoff):TT_POLICY.requiredWorkMs);
 const goalTargetMs=signedPolicy?normalizedGoalMs(cutoffWorkMs,true):Number.isFinite(cutoffWorkMs)&&cutoffWorkMs>TT_POLICY.requiredWorkMs?
  normalizedGoalMs(cutoffWorkMs):TT_POLICY.requiredWorkMs;
 const goalLabel=timeTrackerGoalLabel(goalTargetMs,!!signedPolicy);
 const session=active?timeTrackerSessionElapsed(active.clockIn,now,goalTargetMs,signedPolicy,creditStart(result,active)):null;
 const autoDeadline=autoClockout?.status==='PENDING_GPS'?null:
  autoClockout?.overtimeCutoffAt||autoClockout?.nextAt||autoClockout?.cutoffAt;
 const autoUnavailable=active&&result.autoClockoutUnavailable===true;
 const autoLabel=autoUnavailable?'Automatic clock-out status unavailable':
  !autoClockout?'':autoClockout.status==='MONITORING'?
  (autoClockout.overtimeCutoffAt?'Approved overtime scheduled · automatic clock-out at ':
   'Automatic clock-out monitoring · nine-hour threshold at '):
  autoClockout.status==='GRACE'?'Grace period active · automatic clock-out at ':
  autoClockout.status==='OVERTIME'?'Approved overtime active · automatic clock-out at ':
  autoClockout.status==='PENDING_GPS'?'Automatic clock-out pending · fresh foreground GPS required':
  autoClockout.status==='DUE'?'Automatic clock-out due · scheduled cutoff ':
  'Automatic clock-out monitoring unavailable';
 const expected=access?.shiftChanges?.get(access.userId+'|'+(active?timeTrackerManilaDay(active.clockIn):today));
 const canChangeShift=!clockOutDue&&!autoClockoutConfirmPending&&!ojtMode&&access?.moduleRole!=='OJT'&&!active&&!todayRows.length&&!clockPending&&writeReady&&!adminLogged;
 // CP-TT-CHANGE-SHIFT-02: with a change set today, clock-in offers the changed or the regular shift.
 const shiftChoice=!!expected&&canChangeShift;
 const regularHint=shiftChoice?regularShiftHint(access?.userId,access?.latePolicy):'';
 return {expected,canChangeShift,shiftChoice,regularHint,access,records,active,writeReady,clockOutDue,autoClockoutPending,autoClockoutConfirmPending,selfClockOut,t,today,todayRows,credited,status,adminLogged,locationEnabled,geoWarning,automaticGps,geoTitle,geoDescription,employeeDepartment,location,noteRule,activeNoteRule,requireHomeNote,showHomeNote,showActiveHomeNote,autoClockout,overtimeCutoff,cutoffWorkMs,goalTargetMs,goalLabel,session,autoDeadline,autoUnavailable,autoLabel};
}

function clockPage(result,busy,now,clockPending=false,clockPendingAction='clock-out',locationPreference='',{
 success='',clockCorrectionNotice='',geoPromptVisible=false,geoPermission='unknown',geoMessage='',clockStage='idle',workPlanDraft='',displayName='',referenceShell=false,gpsDiagnosticsAvailable=false,ojtMode=false
}={}){
 const {expected,canChangeShift,shiftChoice,regularHint,access,records,active,writeReady,clockOutDue,autoClockoutPending,autoClockoutConfirmPending,selfClockOut,t,today,todayRows,credited,status,adminLogged,locationEnabled,geoWarning,automaticGps,geoTitle,geoDescription,employeeDepartment,location,noteRule,activeNoteRule,requireHomeNote,showHomeNote,showActiveHomeNote,autoClockout,overtimeCutoff,cutoffWorkMs,goalTargetMs,goalLabel,session,autoDeadline,autoUnavailable,autoLabel}=timeTrackerClockModel(result,busy,now,clockPending,clockPendingAction,locationPreference,{
  success,clockCorrectionNotice,geoPromptVisible,geoPermission,geoMessage,clockStage,workPlanDraft,displayName,referenceShell,gpsDiagnosticsAvailable,ojtMode
 });
 let html='<div class="tt-clock-stage tt-command-center">'+
  (referenceShell?'<header class="tt-page-banner tt-clock-banner" data-tt-banner="clock">'+bannerArt('clock'):'')+
  '<h2 class="tt-reference-welcome"><span data-tt-welcome-greeting>'+t.greeting+'</span> '+
   esc(referenceShell?(String(displayName||'').trim().split(/\s+/)[0]||'there'):(displayName||(access?.moduleRole==='System Admin'?'System admin':access?.moduleRole)||''))+(referenceShell?'!':'')+'</h2>'+
  (referenceShell?'<p class="tt-page-subtitle">Start or end your attendance session.</p></header>':'')+
  (referenceShell?'<button type="button" class="tt-reference-refresh" data-action="tt-refresh"'+(busy?' disabled':'')+'>Refresh attendance</button>':'')+
  '<div class="tt-command-layout tt-clock-compact" data-session-state="'+(active?'active':'idle')+'">'+
   '<section class="tt-time-dashboard" aria-label="Live time and attendance summary">'+
    '<div class="tt-time-scene" aria-hidden="true">'+
     '<div class="tt-pixi-backdrop" data-pixi="fallback"></div>'+
     '<span class="tt-time-orbit tt-time-orbit-outer"></span>'+
     '<span class="tt-time-orbit tt-time-orbit-inner"></span>'+
     '<span class="tt-time-orbit tt-time-orbit-horizon"></span>'+
    '</div>'+
    '<div class="tt-time-dashboard-head">'+
     '<span class="tt-dashboard-kicker">APSYNTRA <span class="tt-kicker-separator">/</span> TIMEKEEPING</span>'+
     '<span class="tt-timezone-pill">UTC +08:00</span>'+
    '</div>'+
    '<div class="tt-clock-hero">'+
     '<span class="tt-clock-eyebrow">PHILIPPINE STANDARD TIME</span>'+
     '<h3 id="tt-clock-greeting" class="tt-compact-sr">'+t.greeting+'</h3>'+
     '<div class="tt-compact-header"><p id="tt-clock-date">'+t.day+'</p></div>'+
     '<div class="tt-clock-face" role="timer" aria-label="Current Philippine time">'+
      '<span id="tt-clock-hours">'+t.hours+'</span>'+
      '<span class="tt-clock-colon" aria-hidden="true">:</span>'+
      '<span id="tt-clock-minutes">'+t.minutes+'</span>'+
      '<span class="tt-clock-suffix"><span id="tt-clock-seconds">'+t.seconds+
      '</span><span id="tt-clock-period">'+t.period+'</span></span>'+
     '</div>'+
     '<span class="tt-idle-badge '+(active?'tt-badge-active':'')+'">'+status+'</span>'+
     '<p class="tt-clock-source">Live device time displayed in the organization’s timezone</p>'+
    '</div>'+
    (active?'<div class="tt-session-progress-wrap">'+
      '<div class="tt-session-ring">'+
       '<svg viewBox="0 0 128 128" focusable="false" aria-hidden="true">'+
        '<circle class="tt-session-ring-track" cx="64" cy="64" r="54"></circle>'+
        '<circle id="tt-session-progress" class="tt-session-ring-progress" cx="64" cy="64" r="54"'+
         ' stroke-dasharray="339.292" stroke-dashoffset="'+
         (339.292*(1-session.progress)).toFixed(3)+'"></circle></svg>'+
      '<div class="tt-compact-elapsed" role="timer" aria-label="Elapsed time for active attendance session">'+
       '<span>Elapsed this session</span><strong id="tt-session-elapsed" data-clock-in="'+
        esc(active.clockIn)+'"'+(expected?' data-paid-start="'+esc(creditStart(result,active))+'"':'')+' data-goal-target-ms="'+goalTargetMs+'"'+clockPolicyAttrs(ojtMode?active.shiftPolicy:null)+'>'+session.label+'</strong>'+
       '<span class="tt-session-goal">of '+goalLabel+'</span></div></div>'+
       (ojtMode?'<p class="tt-clock-hint" data-tt-ojt-shift-start>9-Hour Shift Starts At: <strong>'+esc(active.shiftPolicy?formatTimeTrackerAutoClockoutTime(active.shiftPolicy.shiftCreditStart):'Policy unavailable')+'</strong></p>':'')+
       '<p class="tt-active-copy">Started '+esc(formatTimeTrackerAutoClockoutTime(active.clockIn))+
       '<span data-tt-auto-clockout-inline'+(autoDeadline?'':' hidden')+'>'+
        ' · auto clock-out <strong data-tt-auto-clockout-inline-time>'+
         esc(autoDeadline?formatTimeTrackerAutoClockoutTime(autoDeadline):'')+'</strong></span>'+
       ' · <span data-tt-goal-remaining="'+esc(creditStart(result,active))+'" data-tt-goal-target-ms="'+goalTargetMs+'"'+clockPolicyAttrs(ojtMode?active.shiftPolicy:null)+'>'+timeTrackerGoalRemaining(creditStart(result,active),now,goalTargetMs,ojtMode?active.shiftPolicy:null)+'</span></p>'+
       '<span class="tt-compact-sr">Elapsed session time includes lunch. Goal progress and total logged exclude the unpaid 12 PM to 1 PM Philippine lunch break.</span>'+
       '<p class="tt-clock-hint tt-auto-clockout-state'+
        (autoUnavailable||autoClockout?.status!=='MONITORING'?'':' tt-compact-sr')+'" role="status"'+
        ((autoClockout||autoUnavailable)?'':' hidden')+'>'+
        '<span data-tt-auto-clockout-label>'+esc(autoLabel)+'</span>'+
        (autoDeadline?'<span data-tt-auto-clockout-deadline-group>'+
         '<strong data-tt-auto-clockout-time>'+esc(formatTimeTrackerAutoClockoutTime(autoDeadline))+'</strong> · '+
         '<span data-tt-auto-clockout-countdown data-deadline="'+esc(autoDeadline)+'">—</span> remaining'+
        '</span>':'')+'</p>'+
      '</div>':'')+
    '<div class="tt-dashboard-section-label">TODAY’S ATTENDANCE</div>'+
    '<div class="tt-session-summary" aria-label="My attendance today">'+
     '<div><span>Sessions today</span><strong>'+todayRows.length+'</strong></div>'+
     '<div'+(active&&todayRows.some(r=>r.id===active.id&&r.creditedMs===null)?' data-tt-live-total="'+esc(creditStart(result,active))+'" data-credited-base="'+todayRows.filter(r=>r.id!==active.id).reduce((sum,r)=>sum+(r.creditedMs||0),0)+'"'+clockPolicyAttrs(ojtMode?active.shiftPolicy:null):'')+'><span>Total logged</span><strong>'+hrs(credited)+'</strong></div>'+
    '</div>'+
    '<p class="tt-dashboard-source">Attendance totals use your authorized TimeTracker records.</p>'+
   '</section>'+
   '<section class="tt-clock-card tt-attendance-console'+(active?' tt-compact-active':'')+'" aria-label="Attendance clock form">'+
    (success?'<div class="tt-clock-confirmed" role="status" aria-live="polite">'+
     '<span class="tt-clock-confirmed-icon" aria-hidden="true">✓</span>'+
     '<div><strong>'+((/^clock out/i.test(success)||success.startsWith('Attendance closed on the server.'))?'Successfully clocked out':'Successfully clocked in')+
     '</strong><p>'+esc(success)+'</p></div></div>':'')+
    (clockCorrectionNotice?'<p class="tt-clock-sync-status" role="status" aria-live="polite">'+esc(clockCorrectionNotice)+'</p>':'')+
    '<div class="tt-console-kicker"><span class="tt-console-kicker-mark" aria-hidden="true"></span> ATTENDANCE CONTROL</div>'+
    (active?'':'<div class="tt-clock-card-head"><h4>'+(clockOutDue?esc(clockOutDue.title):'Ready to start')+'</h4></div>')+
    '<p class="tt-console-description"'+(clockOutDue?' role="status"':'')+'>'+(clockOutDue?esc(clockOutDue.description):active?
     (selfClockOut?TT_SELF_CLOCK_OUT_NOTE:'End the current signed attendance session using a fresh GPS fix.'):
     'GPS is requested only when you start or end a session.')+'</p>'+
    '<form id="tt-clock-form">'+
     (clockOutDue?'':active?
      '<div class="tt-active-session-context" aria-label="Active attendance details">'+
       '<div><span><span aria-hidden="true">⌖</span> Location</span><strong>'+esc(active.location==='Offsite (Home)'?'Offsite · Home':active.location)+'</strong></div>'+
       '<div><span><span aria-hidden="true">▦</span> Department</span><strong>'+esc(active.department)+'</strong></div>'+
      '</div>':
      '<label for="tt-location">Work Location'+select('tt-location',TT_LOCATIONS,'Select location…',location)+'</label>'+
      '<div class="tt-quick-location"><span>Quick select</span>'+
       '<button type="button" data-action="tt-location-shortcut" data-location="Office-Base Duty" aria-pressed="'+
        (location==='Office-Base Duty')+'" class="'+(location==='Office-Base Duty'?'is-selected':'')+'">◴ &nbsp; Office</button>'+
       '<button type="button" data-action="tt-location-shortcut" data-location="Offsite (Home)" aria-pressed="'+
        (location==='Offsite (Home)')+'" class="'+(location==='Offsite (Home)'?'is-selected':'')+'">⌖ &nbsp; Home</button>'+
      '</div>'+
      '<div class="tt-employee-department" aria-label="Assigned employee department">'+
       '<span>Department</span><strong>'+esc(employeeDepartment||'Not assigned')+'</strong>'+
       (employeeDepartment?'':'<small>Ask your TimeTracker administrator to assign your department before clocking in.</small>')+
      '</div>')+
     // CP-TT-FIELD-LOCATION-01: one field, labelled by the chosen work location.
     '<label for="tt-note" class="tt-note-field" id="tt-note-wrap"'+
      ((active?showActiveHomeNote:showHomeNote&&!clockOutDue)?'':' hidden')+
      ' data-tt-note-kind="'+esc((active?activeNoteRule:noteRule).kind||'')+'">'+
      '<span id="tt-note-label">'+esc((active?activeNoteRule:noteRule).label)+'</span>'+(!active?'<span id="tt-note-requirement">'+(requireHomeNote?' (required)':' (optional)')+'</span>':'')+'<textarea id="tt-note"'+((!active&&requireHomeNote&&!clockOutDue)?' required':'')+
      (active?' readonly':'')+(active?' data-tt-synced-work-note="'+esc(active.workNote||'')+'"':'')+
      ' maxlength="500" rows="'+(((active?activeNoteRule:noteRule).kind==='field-location')?'2':'3')+'" aria-describedby="tt-work-plan-validation" placeholder="'+esc((active?activeNoteRule:noteRule).placeholder)+'">'+
      (active?esc(active.workNote||''):esc(workPlanDraft))+'</textarea><span id="tt-work-plan-validation" class="tt-work-plan-validation" role="alert" hidden>'+esc((active?activeNoteRule:noteRule).message||'')+'</span></label>'+
     (geoPromptVisible?'<div class="tt-location-readiness '+(locationEnabled?'is-ready':geoWarning?'needs-action':'needs-permission')+
      '" role="status" aria-live="polite">'+
      '<span class="tt-location-indicator" aria-hidden="true">'+(locationEnabled?'✓':'⌖')+'</span>'+
      '<div class="tt-location-content"><strong>'+esc(geoTitle)+'</strong>'+
      '<p>'+esc(geoDescription)+'</p></div></div>':'')+
     (autoClockoutPending||autoClockoutConfirmPending?
      '<p class="tt-clock-hint" role="status" aria-live="polite">'+
       (autoClockoutPending?'The scheduled automatic clock-out is pending. TimeTracker is obtaining a fresh GPS location and will complete it automatically.':
        'Automatic clock-out is pending. TimeTracker is obtaining a fresh GPS location and will complete this automatically.')+'</p>':
      clockPending?
      '<p class="tt-clock-hint" role="status">'+(clockPendingAction==='clock-in'?'Clock-in':'Clock-out')+
      ' status needs verification. A second attendance write is blocked until a fresh signed read confirms the result.</p>'+
      '<button class="tt-start-button" type="button" data-action="'+(ojtMode?'tt-refresh':'tt-clock-verify')+'"'+
       (busy?' disabled':'')+'>Verify session status</button>':
      '<button class="tt-start-button" '+(clockOutDue?'type="button" data-action="tt-clockout-confirm"':ojtMode?'type="button" data-action="tt-ojt-clock"':(shiftChoice?'type="submit" name="tt-action" data-tt-shift="changed"':'type="submit" name="tt-action"'))+' value="'+
       (active||clockOutDue?'clock-out':'clock-in')+'"'+
       (busy||(!clockOutDue&&(!writeReady||(!active&&!employeeDepartment)||adminLogged))?' disabled':'')+'>'+
       (busy&&clockStage==='auto-location'?'Getting GPS for automatic clock-out…':
        busy&&clockStage==='auto-saving'?'Completing automatic clock-out…':
        busy&&clockStage==='location'?'Getting GPS…':
        busy&&clockStage==='saving'?'Saving securely…':
        busy&&clockStage==='verifying'?'Verifying record…':
        clockOutDue?'Clock out':active?'End session':shiftChoice?'Start my '+formatTimeTrackerAutoClockoutTime(expected)+' shift':'Start session')+'</button>')+
     (shiftChoice?'<small class="tt-clock-hint">Late after '+esc(formatTimeTrackerAutoClockoutTime(expected))+'. Ends 10 hours after you start (1-hour break).</small>'+
      '<button class="tt-secondary-button" type="submit" name="tt-action" value="clock-in" data-tt-shift="regular"'+(busy||!writeReady||!employeeDepartment||adminLogged?' disabled':'')+'>Start regular shift</button>'+
      '<small class="tt-clock-hint">'+esc(regularHint)+'</small>':'')+
     (clockOutDue?'<p class="tt-clock-hint">'+esc(clockOutDue.hint)+'</p>':'')+
     (!ojtMode&&expected&&!shiftChoice?'<p class="tt-clock-hint" role="status">Changed shift · '+esc(formatTimeTrackerAutoClockoutTime(expected))+' PHT</p>':'')+
     (canChangeShift?
      '<button class="tt-secondary-button" type="button" data-action="tt-change-shift"'+(busy?' disabled':'')+'>Change Shift</button>'+
      '<small class="tt-clock-hint">For today only. Pick a later start time; your 9-hour shift moves with it.</small>':'')+
     (adminLogged&&!clockOutDue?
      '<p class="tt-write-restriction" role="status" data-tt-admin-logged>HR or a System Admin already recorded your attendance for today ('+
       esc(formatTimeTrackerAutoClockoutTime(adminLogged.clockIn))+(adminLogged.clockOut?' – '+esc(formatTimeTrackerAutoClockoutTime(adminLogged.clockOut)):'')+
       '). Ask them to correct that log if it needs changes.</p>':'')+
     (!writeReady?
      '<p class="tt-write-restriction" role="status">Live writes remain disabled until server-side offsite work-note, dedicated-board authorization and audit logging are accepted.</p>':
      '')+
    '</form>'+
   '</section>'+
   '<p class="tt-clock-footnote">'+(writeReady?'Session is secured with a fresh GPS fix on start and end.':'Clock actions require signed workspace and backend verification.')+'</p>'+
   (gpsDiagnosticsAvailable?'<div class="tt-gps-diagnostics-tools"><button type="button" class="tt-secondary-button" data-action="tt-gps-diagnostics-copy">Copy GPS diagnostics</button><small>Local browser diagnostics only. Precise coordinates are excluded.</small></div>':'')+
  '</div>'+
 '</div>';
 return html;
}

function compatibleClockNode(current,next){
 if(current.nodeType!==next.nodeType)return false;
 return current.nodeType!==1||current.tagName===next.tagName;
}
function morphClockNode(current,next){
 if(!compatibleClockNode(current,next))return next.cloneNode(true);
 if(current.nodeType===3||current.nodeType===8){
  if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;
  return current;
 }
 for(const attribute of [...current.attributes]){
  if(!next.hasAttribute(attribute.name))current.removeAttribute(attribute.name);
 }
 for(const attribute of [...next.attributes]){
  if(current.getAttribute(attribute.name)!==attribute.value)
   current.setAttribute(attribute.name,attribute.value);
 }
 const previousChildren=[...current.childNodes];
 const nextChildren=[...next.childNodes];
 const retained=new Set();
 nextChildren.forEach((nextChild,index)=>{
  let match=null;
  if(nextChild.nodeType===1&&nextChild.id){
   match=previousChildren.find(child=>!retained.has(child)&&
    child.nodeType===1&&child.id===nextChild.id&&compatibleClockNode(child,nextChild))||null;
  }
  if(!match){
   const candidate=previousChildren[index];
   if(candidate&&!retained.has(candidate)&&
      !(candidate.nodeType===1&&candidate.id)&&compatibleClockNode(candidate,nextChild))
    match=candidate;
  }
  if(!match&&!(nextChild.nodeType===1&&nextChild.id)){
   match=previousChildren.find(child=>!retained.has(child)&&
    !(child.nodeType===1&&child.id)&&compatibleClockNode(child,nextChild))||null;
  }
  const updated=match?morphClockNode(match,nextChild):nextChild.cloneNode(true);
  if(match&&updated!==match&&match.parentNode===current)current.replaceChild(updated,match);
  const reference=current.childNodes[index]||null;
  if(updated!==reference)current.insertBefore(updated,reference);
  retained.add(updated);
 });
 for(const child of [...current.childNodes]){
  if(!retained.has(child))current.removeChild(child);
 }
 return current;
}

/**
 * Apply a signed Clock snapshot without reconciling or moving the Clock DOM.
 * A full local structure change is reserved for a real idle/active transition.
 */
export function syncTimeTrackerClockView(root,{
 result,now=new Date(),clockPending=false,clockPendingAction='clock-out',
 locationPreference='',workPlanDraft='',success='',clockCorrectionNotice='',
 geoPromptVisible=false,geoPermission='unknown',geoMessage='',clockStage='idle',
 forceReconcile=false,displayName='',referenceShell=false,gpsDiagnosticsAvailable=false,clearError=false
}={}){
 const current=root?.querySelector?.('.tt-clock-stage');
 if(!current||result?.status!=='VERIFIED_READ')return false;

 const active=result.active||null;
 const ojtMode=active?.isOjt===true||result.ojtRoster?.mode==='SHARED_LOGIN';
 const currentLayout=current.querySelector('.tt-command-layout');
 const currentIsActive=currentLayout?.dataset.sessionState==='active';
 const nextIsActive=Boolean(active);

 // A signed session identity or pending-action change can also require
 // reconciling the action controls, without replacing the application shell.
 if(currentIsActive!==nextIsActive||forceReconcile){
  const template=document.createElement('template');
  template.innerHTML=clockPage(result,false,now,clockPending,clockPendingAction,
   locationPreference,{success,clockCorrectionNotice,geoPromptVisible,geoPermission,
    geoMessage,clockStage,workPlanDraft,displayName,referenceShell,gpsDiagnosticsAvailable,ojtMode});
  const next=template.content.firstElementChild;
  if(!next||!next.classList.contains('tt-clock-stage'))return false;
  morphClockNode(current,next);
  if(clearError)current.closest('.tt-application')?.querySelector('.tt-feedback-error')?.remove();
  return true;
 }

 if(!active)return true;

 // Keep the existing ring and timer mounted. Update the timer's source only
 // when a signed Clock-In correction actually changes it.
 const elapsed=current.querySelector('#tt-session-elapsed');
 const paidStart=creditStart(result,active);
 if(elapsed&&(elapsed.dataset.clockIn!==String(active.clockIn||'')||elapsed.dataset.paidStart!==paidStart)){
  elapsed.dataset.paidStart=paidStart;
  elapsed.dataset.clockIn=String(active.clockIn||'');
  const goal=current.querySelector('[data-tt-goal-remaining]');
  if(goal)goal.dataset.ttGoalRemaining=paidStart;
  const total=current.querySelector('[data-tt-live-total]');
  if(total)total.dataset.ttLiveTotal=paidStart;
 }
 if(ojtMode){
  const policy=active.shiftPolicy||null;
  const goalTarget=policy?normalizedGoalMs(policy.scheduledTotalMs,true):TT_POLICY.requiredWorkMs;
  const goal=current.querySelector('[data-tt-goal-remaining]');
  const total=current.querySelector('[data-tt-live-total]');
  for(const node of [elapsed,goal,total])if(node){
   if(policy){node.dataset.ttCreditStart=policy.shiftCreditStart;node.dataset.ttCreditCutoff=policy.scheduledCutoff;}
   else{delete node.dataset.ttCreditStart;delete node.dataset.ttCreditCutoff;}
  }
  if(elapsed)elapsed.dataset.goalTargetMs=String(goalTarget);
  if(goal)goal.dataset.ttGoalTargetMs=String(goalTarget);
  updateClockText(current.querySelector('.tt-session-goal'),'of '+timeTrackerGoalLabel(goalTarget,!!policy));
  updateClockText(current.querySelector('[data-tt-ojt-shift-start] strong'),policy?formatTimeTrackerAutoClockoutTime(policy.shiftCreditStart):'Policy unavailable');
 }
 syncTimeTrackerClock(root,now);

 // Session context is patched as text only. Never replace its containers.
 const context=current.querySelector('.tt-active-session-context');
 const values=context?.querySelectorAll('div > strong')||[];
 const locationLabel=active.location==='Offsite (Home)'?'Offsite · Home':String(active.location||'');
 const departmentLabel=String(active.department||'');
 if(values[0])updateClockText(values[0],locationLabel);
 if(values[1])updateClockText(values[1],departmentLabel);

 // The active Work Plan is read-only. Apply a genuine remote correction only
 // when the field is not focused and still matches its last signed value.
 const note=current.querySelector('#tt-note');
 if(note){
  const lastSignedNote=note.dataset.ttSyncedWorkNote??'';
  const nextSignedNote=String(active.workNote||'');
  if(note.dataset.ttSyncedWorkNote!==nextSignedNote&&
     note.value===lastSignedNote&&
     root.ownerDocument?.activeElement!==note){
   if(note.value!==nextSignedNote)note.value=nextSignedNote;
   note.dataset.ttSyncedWorkNote=nextSignedNote;
  }
 }

 // Keep today's summary values accurate without rebuilding their containers.
 const todayKey=timeTrackerManilaDay(now);
 const todayRows=(result.records||[]).filter(row=>
  timeTrackerManilaDay(row.clockIn)===todayKey);
 const summary=current.querySelector('.tt-session-summary');
 const sessionCount=summary?.querySelector(':scope > div:first-child strong');
 updateClockText(sessionCount,todayRows.length);
 const totalRow=summary?.querySelector(':scope > div:nth-child(2)');
 if(totalRow){
  const creditedBase=todayRows.filter(row=>row.id!==active.id)
   .reduce((sum,row)=>sum+(Number(row.creditedMs)||0),0);
  const baseValue=String(creditedBase);
  if(totalRow.dataset.creditedBase!==baseValue)
   totalRow.dataset.creditedBase=baseValue;
  const activeIsToday=todayRows.some(row=>
   row.id===active.id&&row.creditedMs===null);
  if(activeIsToday){
   const liveStart=paidStart;
   if(totalRow.dataset.ttLiveTotal!==liveStart)
    totalRow.dataset.ttLiveTotal=liveStart;
  }else{
   delete totalRow.dataset.ttLiveTotal;
   updateClockText(totalRow.querySelector('strong'),hrs(creditedBase));
  }
 }

 // Reconcile automatic clock-out messaging in stable, pre-mounted nodes.
 const autoClockout=result.autoClockout?.recordId===active.id?result.autoClockout:null;
 const autoUnavailable=result.autoClockoutUnavailable===true;
 const autoDeadline=autoClockout?.status==='PENDING_GPS'?'':
  String(autoClockout?.overtimeCutoffAt||autoClockout?.nextAt||autoClockout?.cutoffAt||'');
 const autoLabel=autoUnavailable?'Automatic clock-out status unavailable':
  !autoClockout?'':autoClockout.status==='MONITORING'?
  (autoClockout.overtimeCutoffAt?'Approved overtime scheduled · automatic clock-out at ':
   'Automatic clock-out monitoring · nine-hour threshold at '):
  autoClockout.status==='GRACE'?'Grace period active · automatic clock-out at ':
  autoClockout.status==='OVERTIME'?'Approved overtime active · automatic clock-out at ':
  autoClockout.status==='PENDING_GPS'?'Automatic clock-out pending · fresh foreground GPS required':
  autoClockout.status==='DUE'?'Automatic clock-out due · scheduled cutoff ':
  'Automatic clock-out monitoring unavailable';
 const inlineDeadline=current.querySelector('[data-tt-auto-clockout-inline]');
 if(inlineDeadline){
  inlineDeadline.hidden=!autoDeadline;
  updateClockText(inlineDeadline.querySelector('[data-tt-auto-clockout-inline-time]'),
   autoDeadline?formatTimeTrackerAutoClockoutTime(autoDeadline):'');
 }
 const autoState=current.querySelector('.tt-auto-clockout-state');
 if(autoState){
  autoState.hidden=!autoClockout&&!autoUnavailable;
  autoState.classList.toggle('tt-compact-sr',!autoUnavailable&&autoClockout?.status==='MONITORING');
  updateClockText(autoState.querySelector('[data-tt-auto-clockout-label]'),autoLabel);
  let deadlineGroup=autoState.querySelector('[data-tt-auto-clockout-deadline-group]');
  if(!autoDeadline&&deadlineGroup){
   deadlineGroup.remove();
   deadlineGroup=null;
  }else if(autoDeadline&&!deadlineGroup){
   deadlineGroup=root.ownerDocument.createElement('span');
   deadlineGroup.dataset.ttAutoClockoutDeadlineGroup='';
   const deadlineText=root.ownerDocument.createElement('strong');
   deadlineText.dataset.ttAutoClockoutTime='';
   const countdown=root.ownerDocument.createElement('span');
   countdown.dataset.ttAutoClockoutCountdown='';
   deadlineGroup.append(deadlineText,root.ownerDocument.createTextNode(' · '),countdown,
    root.ownerDocument.createTextNode(' remaining'));
   autoState.append(deadlineGroup);
  }
  if(deadlineGroup){
   const deadlineText=deadlineGroup.querySelector('[data-tt-auto-clockout-time]');
   const countdown=deadlineGroup.querySelector('[data-tt-auto-clockout-countdown]');
   updateClockText(deadlineText,formatTimeTrackerAutoClockoutTime(autoDeadline));
   if(countdown&&countdown.dataset.deadline!==autoDeadline)
    countdown.dataset.deadline=autoDeadline;
  }
 }

 return true;
}

function attendanceTable(records){
 return '<div class="table-scroll"><table class="board-table">'+
  '<thead><tr><th>Clock In</th><th>Clock Out</th><th>Location</th>'+
  '<th>Department</th><th>Status</th><th>Credited work</th></tr></thead><tbody>'+
  (records.slice(0,200).map(r=>'<tr><td>'+esc(date(r.clockIn))+'</td>'+
   '<td>'+esc(date(r.clockOut))+'</td><td>'+esc(r.location)+'</td>'+
   '<td>'+esc(r.department)+'</td><td>'+esc(r.classification)+' · '+esc(r.status)+'</td>'+
   '<td>'+esc(r.creditedMs===null?'Active':hrs(r.creditedMs))+'</td></tr>').join('')||
   '<tr><td colspan="6">No authenticated attendance records for this view.</td></tr>')+
  '</tbody></table></div>';
}
function historyPage(result,period,busy,view){
 const periodOptions=[
  ['today','Today'],['week','This week'],['month','This month'],['all','All history']
 ];
 const rows=view==='reports'?filterMyAttendancePeriod(result.records,period):result.records;
 return '<div class="tt-secondary-content">'+
  heading(view==='reports'?'My attendance reports':'My attendance history',
   'Authorized personal attendance records from the centralized TimeTracker store.')+
  '<div class="tt-content-panel"><div class="tt-panel-toolbar">'+
   '<h4>'+esc(view==='reports'?'Attendance report':'My attendance history')+'</h4>'+
   (view==='reports'?'<label for="tt-report-period">Report period <select id="tt-report-period">'+
     periodOptions.map(([key,label])=>'<option value="'+key+'"'+
      (period===key?' selected':'')+'>'+label+'</option>').join('')+'</select></label>':'')+
   '<button class="secondary" type="button" data-action="tt-export"'+
    (busy||!rows.length?' disabled':'')+'>Export my attendance CSV</button></div>'+
   attendanceTable(rows)+
   '<p class="tt-muted">Only your signed account’s records are displayed. GPS evidence, privileged audit payloads and other employees’ records are not included.</p>'+
  '</div></div>';
}

/** OJT keeps its existing personal Clock and gains strictly read-only views. */
export function renderTimeTrackerOjtSharedRead(sharedRead){
 if(!sharedRead)return '<p class="tt-muted">Shared attendance and OT are unavailable. Refresh to retry.</p><button type="button" class="secondary" data-action="tt-refresh">Refresh shared records</button>';
 const rows=timeTrackerLogRowsForSnapshot({status:'VERIFIED_READ',sharedRead});
 const attendance=rows.slice().sort((a,b)=>Date.parse(b.clockIn)-Date.parse(a.clockIn));
 const ot=sharedRead.overtime||[];
 const table=(headers,records)=>'<div class="table-scroll"><table class="board-table"><thead><tr>'+
  headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
  (records.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')||
   '<tr><td colspan="'+headers.length+'">No authorized records.</td></tr>')+'</tbody></table></div>';
 return '<section class="tt-secondary-content" aria-label="Shared attendance and overtime">'+
  '<h3>Shared records</h3><p class="tt-muted">View authorized employee and intern records. Read-only.</p>'+
  '<button type="button" class="secondary" data-action="tt-refresh">Refresh shared records</button>'+
  '<details><summary>Attendance Log ('+attendance.length+')</summary>'+
  table(['Employee','Department','Clock In','Clock Out','Status'],attendance.map(r=>[
   r.name,r.department,date(r.clockIn),date(r.clockOut),r.status]))+'</details>'+
  '<details><summary>Overtime ('+ot.length+')</summary>'+
  table(['Employee','Date','Requested Hours','Status'],ot.map(r=>[
   r.name,r.date,timeTrackerOtDurationLabel(r.durationMinutes),r.status==='Submitted'?'Pending':r.status]))+
  '</details></section>';
}
/** Presentation-only projection. Never use the projected access for an RPC or a write. */
export function projectTimeTrackerOjtView(result,selected,attendance,now=new Date()){
 if(result?.status!=='VERIFIED_READ'||result.ojtRoster?.mode!=='SHARED_LOGIN'||
  !selected?.id||selected.id!==attendance?.internId||
  !result.ojtRoster.interns?.some(row=>row.id===selected.id))return null;
 const records=attendance.records.map(row=>({
  ...row,id:'ojt:'+row.id,ownerId:'cloud:'+selected.id,name:row.name||attendance.name,
  department:'OJT',...timeTrackerOjtArrival(row.clockIn,row.shiftPolicy),
  creditedMs:row.clockOut?(row.shiftPolicy?.creditedTotalMs??creditedAttendanceMs(row.clockIn,row.clockOut)):null,
  ...(row.clockOut&&Number.isSafeInteger(row.shiftPolicy?.creditedTotalMs)?{workDurationMs:row.shiftPolicy.creditedTotalMs}:{}),isOjt:true
 }));
 const directory=[{id:selected.id,display_name:attendance.name,status:'active'}];
 const baseOverview=projectTimeTrackerOverview({
  value:{version:1,records:records.map(row=>({
   id:row.id,ownerId:row.ownerId,clockIn:{timestamp:row.clockIn,location:row.location,department:row.department},
   clockOut:row.clockOut?{timestamp:row.clockOut}:null,
   ...(Number.isSafeInteger(row.workDurationMs)?{creditedMsOverride:row.workDurationMs}:{})
  }))},directory,userId:selected.id,moduleRole:'Employee',now
 });
 const overview=mergeTimeTrackerOjtOverview(baseOverview,records.map(row=>({...row,internId:selected.id})),now,selected.id);
 const signed=attendance.sharedRead;
 const ownLog=records.map(row=>({...row,ownerId:'ojt:'+selected.id,clockOutBasis:row.clockOut?ojtClosureLabel(row.closureMethod):''}));
 const peerRows=signed?timeTrackerLogRowsForSnapshot({status:'VERIFIED_READ',sharedRead:signed}):[];
 const byId=new Map(peerRows.map(row=>[row.id,row]));
 for(const row of ownLog)byId.set(row.id,row);
 const active=records.find(row=>row.status==='Active');
 const cutoff=active?.shiftPolicy?.scheduledCutoff||active?.scheduledCutoff;
 const overtime=active&&(active.shiftPolicy?active.shiftPolicy.paidOtMinutes>0:signed?.overtime?.some(r=>r.status==='Approved'&&r.attendanceRecordId===active.id));
 return {...result,clockOnly:false,sharedRead:null,autoClockout:active&&cutoff?{recordId:active.id,status:'MONITORING',cutoffAt:cutoff,overtimeCutoffAt:overtime?cutoff:null}:null,autoClockoutUnavailable:false,
  access:{...result.access,userId:selected.id,name:attendance.name,moduleRole:'Employee',employeeDepartment:'OJT',
   overviewDirectory:directory,attendanceWritesAccepted:false,manualOtManager:false,
   ojtReadOnly:!signed?.ojtParity,otContractActive:signed?.ojtParity===true,durationOtContractActive:signed?.ojtParity===true,internSessions:records},
  records,active:records.find(row=>row.status==='Active')||null,overview,
  log:{scope:signed?.log?.scope||'OWN_ATTENDANCE_ONLY',rows:[...byId.values()]},
  otRequests:signed?.overtime||[],ojtSharedReadUnavailable:!signed
 };
}
export function renderTimeTrackerNative({
 result=null,displayName='',referenceShell=false,busy=false,clockPending=false,clockPendingAction='clock-out',locationPreference='',workPlanDraft='',ojtWorkPlanDraft='',geoPromptVisible=false,geoPermission='unknown',geoMessage='',clockStage='idle',clockCorrectionNotice='',error='',success='',period='all',view='clock',now=new Date(),employeesSearch='',employeesTab='directory',employeesDepartment='',overviewFilters={},logFilters={},reportFilters={},calendarMonth='',calendarSelectedDay='',otFilters={},otManualVisibleCount=50,otExpandedRequestIds=[],otModalOpen=false,otDraft={},hoursWeekOffset=0,hoursMonth='',hoursSelectedDay='',teamEligible=false,teamDirectory=null,teamFilters={},teamBusy=false,teamError='',monitorResult=null,monitorHistory=[],monitorBusy=false,monitorError='',
 logGpsEligible=false,logGpsData=null,logGpsBusy=false,logGpsError='',logGpsErrorRecordId='',logExpandedRecordIds=[],mapEnabled=false,mapTheme='map',gpsEligible=false,gpsData=null,gpsView='map',gpsFilters={},gpsBusy=false,gpsError='',geofence=null,geofenceDraft={},geofenceAssignDraft={},geofenceBusy=false,geofenceError='',geofenceSuccess='',
 adminEligible=false,adminFullAccess=adminEligible,adminCanCreate=adminFullAccess,adminDirectory=[],adminSelectedIds=[],adminEditor=null,adminDeleteConfirm=null,adminBusy=false,adminError='',adminSuccess='',
 ojtSelected=null,ojtAttendance=null,ojtBusy=false,ojtPending=false,ojtError='',ojtSuccess='',
 ojtLocationSelection='Office-Base Duty',ojtGeoProgress='',gpsDiagnosticsAvailable=false,reportLeave=null,holidayManager=null
}={}){
 const sharedOjt=result?.status==='VERIFIED_READ'&&['SHARED_LOGIN','SHARED_DISABLED','SERVICE_UNAVAILABLE','SETUP_REQUIRED'].includes(result.ojtRoster?.mode);
 const ojtMode=sharedOjt&&result.ojtRoster.mode==='SHARED_LOGIN';
 if(sharedOjt){
  const projected=projectTimeTrackerOjtView(result,ojtSelected,ojtAttendance,now);
  if(!projected)return '<section class="tt-native"><div class="tt-unavailable" role="status">'+
   (busy||ojtBusy?'Loading verified intern attendance…':
    ojtError?'<span role="alert">'+esc(ojtError)+'</span>':
    'Intern attendance could not be verified. Refresh or use the app-wide Switch intern control.')+
   '<button type="button" class="secondary" data-action="tt-refresh">Refresh</button></div></section>';
  result=projected;
  displayName=ojtAttendance.name;
  busy=busy||ojtBusy;
  clockPending=ojtPending;clockPendingAction=result.active?'clock-out':'clock-in';
  teamEligible=false;gpsEligible=false;logGpsEligible=false;adminEligible=false;adminFullAccess=false;adminCanCreate=false;
  mapEnabled=false;gpsDiagnosticsAvailable=false;
  workPlanDraft=ojtWorkPlanDraft;locationPreference=ojtLocationSelection;
  error=ojtError;success=ojtSuccess;
  geoPromptVisible=!!ojtGeoProgress;geoMessage=ojtGeoProgress;clockStage=ojtGeoProgress?'location':'idle';
 }
 const verified=result?.status==='VERIFIED_READ';
 const timedOut=!verified&&!busy&&/canceling statement due to statement timeout|\b57014\b/i.test(error);
 const ojtAdminEligible=verified&&['System Admin','IT Administrator'].includes(result?.access?.moduleRole);
 const employeesEligible=verified&&canViewTimeTrackerEmployees(result.access);
 const selected=((view==='employees'&&!employeesEligible)||(view==='team'&&teamEligible!==true)||
  (view==='gps'&&gpsEligible!==true)||(view==='leave'&&(!verified||sharedOjt)))?'clock':
 ['overview','clock','employees','log','reports','calendar','ot','leave','hours','team','monitor','gps'].includes(view)?view:'clock';
 const reference=referenceShell&&verified;
 // Every signed page except Clock carries one centered title (Clock keeps its greeting).
 const pageTitle=verified&&selected!=='clock'?(TT_PAGE_TITLES[selected]||''):'';
 const referencePage=reference&&['overview','reports','calendar','hours','monitor'].includes(selected);
 let html='<section class="tt-native" aria-label="TimeTracker attendance application"><div class="fm1-app tt-application" data-tt-view="'+selected+'" data-tt-application-root'+(reference?' data-tt-reference-shell':'')+(pageTitle?' data-tt-page-titled':'')+'>'+
  (reference?'':head(verified?result.access:null,busy,selected,timedOut))+
  navigation(selected,busy,verified&&teamEligible===true,verified&&gpsEligible===true,employeesEligible,verified&&!sharedOjt)+
  (pageTitle?pageBanner(selected,pageTitle):'')+
  // CP-SHELL-04: GPS carries its own intro, status and refresh like the reference pages.
  (referencePage||(reference&&selected==='gps')||selected==='employees'||selected==='leave'||(verified&&['log','ot'].includes(selected))?'':applicationHeading(selected,busy,verified&&adminEligible,verified&&adminFullAccess)+((timedOut||verified&&(selected==='log'||(selected==='clock'&&(ojtMode||(TT_LIVE_ATTENDANCE_WRITES_ACCEPTED&&result.access?.attendanceWritesAccepted===true)))))?'':notifications(verified,verified&&result.access?.attendanceWritesAccepted===true,busy)));
 if(busy&&verified&&selected==='clock')html+='<div class="tt-clock-sync-status" role="status" aria-live="polite">'+
  '<span class="tt-inline-spinner" aria-hidden="true"></span>Synchronizing signed attendance…</div>';
 if(error)html+='<div class="tt-feedback tt-feedback-error" role="alert">'+esc(error)+'</div>';
 if(success&&selected!=='clock')html+='<div class="tt-feedback tt-feedback-success" role="status">'+esc(success)+'</div>';
 if(!verified){
  html+='<div class="tt-unavailable"><div class="tt-signed-loading" role="status" aria-live="polite">'+
   (busy?'<span class="tt-loading-indicator" aria-hidden="true"></span>'+
    '<h3>Connecting to TimeTracker</h3>'+
    '<p>Verifying your signed account and latest attendance record…</p>'+
    '<small>Your Clock screen will appear automatically. No attendance action is being submitted.</small>':
    timedOut?'<h3>Attendance temporarily unavailable</h3>'+
    '<p>The signed attendance request timed out. Refresh to try again. This read does not submit an attendance or Clock action.</p>':
    '<h3>Attendance access needs verification</h3>'+
    '<p>Signed workspace, board or module access is unavailable. Refresh or sign in again.</p>')+
   '</div></div>'+applicationFooter()+'</div></section>';
  return html;
 }
 if(ojtMode&&result.ojtSharedReadUnavailable&&['log','reports','calendar','ot'].includes(selected))
  html+='<p class="tt-muted" role="status">Shared records are unavailable. Only verified personal attendance is available; refresh to retry.</p>';
 if(result.otUnavailable&&['log','reports','calendar','ot','overview'].includes(selected))
  html+='<p class="tt-muted" role="status" data-tt-ot-unavailable>Overtime could not be loaded just now. Attendance is shown without approved overtime; refresh to try again.</p>';
 if(result.ojtPeerReadUnavailable&&['log','reports','calendar'].includes(selected))
  html+='<p class="tt-muted" role="status">OJT intern attendance is temporarily unavailable. Standard attendance remains available; refresh to retry.</p>';
 if(selected==='leave')html+='<section id="tt-lrm-host" class="tt-secondary-content" aria-label="Leave Manager"></section>';
 if(selected==='overview'){
  html+=referencePage?renderReferenceOverview(result,now,overviewFilters):renderTimeTrackerOverview({
  overview:result.overview,access:result.access,now,filters:overviewFilters
 });
 }
 if(selected==='clock')html+=clockPage(result,busy,new Date(now),clockPending,clockPendingAction,locationPreference,{
  success,clockCorrectionNotice,geoPromptVisible,geoPermission,geoMessage,clockStage,workPlanDraft,displayName,referenceShell:reference,gpsDiagnosticsAvailable,ojtMode
 });
 if(selected==='employees'){
  html+=renderTimeTrackerEmployees({
   directory:result.access?.employees,access:result.access,search:employeesSearch,
   tab:employeesTab,department:employeesDepartment,loading:busy,ojtAdmin:result.ojtAdmin,
   ojtAttendance:result.ojtAdminAttendance,ojtBusy
  });
 }
 // A Clock-only snapshot is not a verified Log history.
 if(selected==='log'&&result.clockOnly===true){
  html+='<section class="tt-log tt-log-command" aria-label="Attendance Log" data-tt-log-reference aria-busy="true">'+
   '<header class="tt-log-reference-header"><h2>Attendance Log</h2></header>'+
   '<div class="tt-log-entry-status" role="status" aria-live="polite">'+
   '<span class="tt-inline-spinner" aria-hidden="true"></span>Loading attendance sessions…</div></section>';
  return html+applicationFooter()+'</div></section>';
 }
 if(selected==='log')html+=renderTimeTrackerLog({
  // CP-TT-LOG-LEAVE-01: approved leave is displayed alongside attendance.
  records:timeTrackerLogRowsWithLeave(result,reportLeave?.data),
   otRequests:result.otRequests||[],otContractActive:result.access?.otContractActive===true,
  scope:result.sharedRead?.log?.scope||result.log?.scope||'OWN_ATTENDANCE_ONLY',
  filters:logFilters,now,busy,
  gpsEligible:logGpsEligible,gpsData:logGpsData,gpsBusy:logGpsBusy,gpsError:logGpsError,
  gpsErrorRecordId:logGpsErrorRecordId,expandedRecordIds:logExpandedRecordIds,mapEnabled,mapTheme,
  adminEligible,adminFullAccess,adminCanCreate,ojtAdminEligible,adminDirectory,
  adminDepartments:adminEditor?.departments||result.access?.departmentCatalog?.departments||[],
  selectedIds:adminSelectedIds,adminEditor,adminDeleteConfirm,adminBusy,adminError,adminSuccess
 });
 if(selected==='reports'){
  html+=referencePage?renderReferenceReports(result,now,period,reportFilters,busy,reportLeave):renderTimeTrackerReports({
  rows:timeTrackerLogRowsForSnapshot(result),
  scope:result.sharedRead?.log?.scope||result.log?.scope||'OWN_ATTENDANCE_ONLY',
  period,filters:reportFilters,now,busy,
  otRequests:result.otRequests||[],otContractActive:result.access?.otContractActive===true
 });
 }
 if(selected==='calendar'){
  html+=referencePage?renderReferenceCalendar(result,now,calendarMonth,calendarSelectedDay):renderTimeTrackerCalendar({
  records:timeTrackerLogRowsForSnapshot(result),
  scope:result.sharedRead?.log?.scope||result.log?.scope||'OWN_ATTENDANCE_ONLY',
  month:calendarMonth,selectedDay:calendarSelectedDay,now,busy
 });
  // CP-TT-HOLIDAYS-01: HR keeps the holiday list from the Calendar.
  if(holidayManager?.open)html+=renderTimeTrackerHolidayManager(result.holidays,holidayManager);
 }
 if(selected==='team')html+=renderTimeTrackerTeam({
  directory:teamDirectory,access:{...result.access,bootstrapTeamEligible:teamEligible===true},
  filters:teamFilters,loading:teamBusy,error:teamError,now
 });
 if(selected==='gps')html+=renderTimeTrackerGps({
  data:gpsData,eligible:gpsEligible,view:gpsView,filters:gpsFilters,
  loading:gpsBusy,error:gpsError,now,mapEnabled,
  geofence,geofenceDraft,geofenceAssignDraft,geofenceBusy,geofenceError,geofenceSuccess,
  directory:result?.access?.overviewDirectory||[]
 });
 if(selected==='monitor'){
  html+=referencePage?renderReferenceMonitor({result:monitorResult,history:monitorHistory,loading:monitorBusy,error:monitorError,now}):renderTimeTrackerMonitor({
  result:monitorResult,history:monitorHistory,loading:monitorBusy,error:monitorError,now
 });
 }
 if(selected==='hours'){
  html+=referencePage?renderReferenceHours(result,now,hoursWeekOffset,hoursMonth,hoursSelectedDay):renderTimeTrackerMyHours({
  records:result.records,access:result.access,
  weekOffset:hoursWeekOffset,month:hoursMonth,
  selectedDay:hoursSelectedDay,now,busy
 });
 }
 if(selected==='ot')html+=renderTimeTrackerOvertime({
  requests:result.otRequests||[],access:result.access,
  filters:otFilters,manualVisibleCount:otManualVisibleCount,expandedRequestIds:otExpandedRequestIds,modalOpen:otModalOpen,form:otDraft,now,busy,
  selfName:displayName
 });
 html+=applicationFooter()+'</div></section>';
 return html;
}
