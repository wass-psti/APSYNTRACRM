// CP-FT-ROLES-01: FuelTrans Support role configuration and Shift Handover roster.
// The roster comes from public.fueltrans_role_roster_v1 (Supabase); profile
// pictures are the members' APSYNTRA CRM avatars (profiles.avatar_path),
// hydrated by the host with short-lived signed URLs. Initials are the fallback.
import {registeredRoleName} from '../registered-role-name.js';
import {lucideMarkup} from '../lucide-icons.js?v=cp-ft-shift-attendance-47-20261217';

export const ROLE_OPTIONS01=Object.freeze([
 ['global_l1_support','L1 Support Engineer'],
 ['local_l2_support','L2 Escalation Engineer'],
 ['admin','System Admin'],
 ['call_center_specialist','Call Center Specialist'],
 ['watchdog_employee','Watchdog Employee'],
 ['fueltrans','FuelTrans Staff'],
 ['viewer','Viewer']
]);
const ROLE_LABEL01=new Map([...ROLE_OPTIONS01,['unioil','Client · UNIOIL'],['aramco','Client · ARAMCO'],['rephil','Client · REPHIL'],['petron','Client · PETRON']]);
export function roleLabel01(role){return role?ROLE_LABEL01.get(role)||String(role).replaceAll('_',' '):'No access';}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AVATAR=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Validate the server roster; reject anything outside the published contract. */
export function normalizeRoster01(data,workspaceId){
 if(!data||data.contract!=='fueltrans-role-roster-v1'||data.workspaceId!==workspaceId||!Array.isArray(data.members))
  throw Error('Role configuration returned an unexpected roster.');
 const members=data.members.map(m=>{
  if(!m||!UUID.test(String(m.userId||'')))throw Error('Role configuration returned an invalid member.');
  const avatarPath=typeof m.avatarPath==='string'&&AVATAR.test(m.avatarPath)&&m.avatarPath.split('/')[0].toLowerCase()===m.userId.toLowerCase()?m.avatarPath:null;
  return {userId:m.userId,name:(n=>n==='Registered name unavailable'?String(m.email||'Workspace member'):n)(registeredRoleName(String(m.name||''))),
   email:typeof m.email==='string'?m.email:null,avatarPath,role:typeof m.role==='string'?m.role:null,
   enabled:m.enabled===true,status:m.status??null,clientManaged:m.clientManaged===true,
   protected:m.protected===true,updatedAt:typeof m.updatedAt==='string'?m.updatedAt:null};
 });
 return {canManage:data.canManage===true,members};
}

export function initials01(name){
 return String(name||'?').trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0]).join('').toUpperCase()||'?';
}
/** CRM avatar slot: the host replaces the initials with the member's signed profile picture. */
export function avatar01(member,size='md'){
 const img=member.avatarPath?`<img class="ft-role-avatar-img" data-avatar-current data-avatar-path="${esc(member.avatarPath)}" data-avatar-user-id="${esc(member.userId)}" alt="" hidden>`:'';
 return `<span class="ft-role-avatar ft-role-avatar-${size}" aria-hidden="true"><span data-avatar-initials>${esc(initials01(member.name))}</span>${img}</span>`;
}

export function engineers01(members){
 const active=members.filter(m=>m.enabled);
 const byName=(a,b)=>a.name.localeCompare(b.name);
 return {
  l1:active.filter(m=>m.role==='global_l1_support').sort(byName),
  l2:active.filter(m=>m.role==='local_l2_support').sort(byName),
  admins:active.filter(m=>m.role==='admin').sort(byName),
  callCenter:active.filter(m=>m.role==='call_center_specialist').sort(byName)
 };
}

/** Day shift only (Shift A, 06:00–18:00 Asia/Manila); no night coverage. */
export function shiftState01(now=new Date()){
 const ph=new Date(now.getTime()+8*3600000);
 const minutes=ph.getUTCHours()*60+ph.getUTCMinutes(),seconds=minutes*60+ph.getUTCSeconds();
 const onShift=minutes>=360&&minutes<1080;
 const date=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(now);
 const remaining=onShift?1080*60-seconds:((seconds<360*60?360*60:(1440+360)*60)-seconds);
 const pad=n=>String(n).padStart(2,'0');
 const countdown=`${pad(Math.floor(remaining/3600))}:${pad(Math.floor(remaining%3600/60))}:${pad(remaining%60)}`;
 return {onShift,date,countdown,remainingSeconds:remaining};
}

const icon47=name=>`<svg class="ft-icon47" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${lucideMarkup(name)}</svg>`;
const ISO47=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;
const time47=v=>v?new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date(v)):'';
const day47=v=>v?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date(v)):'';
export const SHIFT_GROUPS47=Object.freeze([
 ['global_l1_support','L1 Support','l1','headset'],
 ['local_l2_support','L2 Escalation','l2','shield-check'],
 ['call_center_specialist','Call Center','cc','phone'],
 ['admin','System Admins','admin','users']
]);

/**
 * CP-FT-SHIFT-ATTENDANCE-47 / CP-FT-UI-27: validate public.fueltrans_shift_attendance_v2
 * (or v1 while v2 is not installed). Clock status comes from TimeTracker: active
 * (clocked in, not out), clocked_out, not_clocked_in. v2 adds approved leave and a
 * server-judged onShift; with v1 the leave status is unknown (leaveKnown=false).
 */
export function normalizeShiftAttendance47(data,workspaceId){
 const version=data?.contract==='fueltrans-shift-attendance-v2'?2:data?.contract==='fueltrans-shift-attendance-v1'?1:0;
 if(!data||!version||data.workspaceId!==workspaceId||!Array.isArray(data.members))
  throw Error('Shift attendance returned an unexpected result.');
 const at=v=>typeof v==='string'&&ISO47.test(v)&&Number.isFinite(Date.parse(v))?v:null;
 const members=data.members.map(m=>{
  if(!m||!UUID.test(String(m.userId||''))||!SHIFT_GROUPS47.some(g=>g[0]===m.role))throw Error('Shift attendance returned an invalid member.');
  const status=['active','clocked_out','not_clocked_in'].includes(m.status)?m.status:'not_clocked_in';
  const avatarPath=typeof m.avatarPath==='string'&&AVATAR.test(m.avatarPath)&&m.avatarPath.split('/')[0].toLowerCase()===m.userId.toLowerCase()?m.avatarPath:null;
  return {userId:m.userId,name:(n=>n==='Registered name unavailable'?'Workspace member':n)(registeredRoleName(String(m.name||''))),avatarPath,role:m.role,status,
   clockInAt:at(m.clockInAt),clockOutAt:at(m.clockOutAt),shiftStartAt:at(m.shiftStartAt),regularEndAt:at(m.regularEndAt),
   overtimeMinutes:Number.isSafeInteger(m.overtimeMinutes)&&m.overtimeMinutes>0?m.overtimeMinutes:0,overtimeEndAt:at(m.overtimeEndAt),
   leaveKnown:version===2,onLeave:version===2&&m.onLeave===true,
   leaveType:version===2&&m.onLeave===true&&typeof m.leaveType==='string'?m.leaveType.slice(0,80):null,
   leavePaid:version===2&&m.onLeave===true?m.leavePaid!==false:null,
   serverOnShift:version===2&&typeof m.onShift==='boolean'?m.onShift:null};
 });
 return {day:typeof data.day==='string'?data.day:'',version,generatedAt:at(data.generatedAt),members};
}

/**
 * CP-FT-UI-27: a member is Available only when they are not on approved leave AND
 * are currently on shift: clocked in, not clocked out, and before the end of their
 * 9-hour shift or, with approved overtime today, before the overtime end.
 * Returns one of: on_leave, overtime, available, shift_ended, clocked_out, not_clocked_in.
 */
export function shiftAvailability27(m,now=Date.now()){
 if(m.onLeave)return 'on_leave';
 if(m.status!=='active')return m.status;
 const t=typeof now==='number'?now:Date.parse(now);
 const regularEnd=m.regularEndAt?Date.parse(m.regularEndAt):null;
 const end=m.overtimeEndAt?Date.parse(m.overtimeEndAt):regularEnd;
 if(end!==null&&t>=end)return 'shift_ended';
 if(m.overtimeEndAt&&regularEnd!==null&&t>=regularEnd)return 'overtime';
 return 'available';
}
export const isAvailable27=state=>state==='available'||state==='overtime';
const STATE_LABEL27={on_leave:'On leave',overtime:'Available · OT',available:'Available',shift_ended:'Shift ended',clocked_out:'Clocked out',not_clocked_in:'Not clocked in',unknown:'Status unknown'};
const STATE_CLASS27={on_leave:'is-leave',overtime:'is-available is-overtime',available:'is-available',shift_ended:'is-ended',clocked_out:'is-out',not_clocked_in:'is-absent',unknown:'is-unknown'};

function attendanceRow47(m,today,now){
 const state=shiftAvailability27(m,now),active=m.status==='active',out=m.status==='clocked_out';
 const carried=active&&m.clockInAt&&today&&day47(m.clockInAt)!==today;
 const lines=[];
 if(m.onLeave)lines.push(`${m.leaveType||'Approved leave'} today${m.leavePaid===false?' (without pay)':''}`);
 if(m.clockInAt)lines.push(`In ${time47(m.clockInAt)}${carried?' (since '+day47(m.clockInAt)+')':''}${out&&m.clockOutAt?' · Out '+time47(m.clockOutAt):''}`);
 if(m.shiftStartAt&&m.regularEndAt)lines.push(`9-hour shift ${time47(m.shiftStartAt)} – ${time47(m.regularEndAt)}`);
 if(m.overtimeMinutes&&m.overtimeEndAt)lines.push(`Approved OT until ${time47(m.overtimeEndAt)} (${Math.floor(m.overtimeMinutes/60)}h${m.overtimeMinutes%60?' '+(m.overtimeMinutes%60)+'m':''})`);
 return `<li class="ft-shift-person is-${state.replaceAll('_','-')}" data-shift-state="${state}"><span class="ft-shift-avatar">${avatar01(m)}<span class="ft-presence${isAvailable27(state)?' is-on':''}" aria-hidden="true"></span></span>
  <span class="ft-shift-person-text"><strong>${esc(m.name)}</strong><small class="ft-mono">${lines.length?lines.map(esc).join('<br>'):'No TimeTracker log today'}</small></span>
  <span class="ft-shift-state ${STATE_CLASS27[state]}">${STATE_LABEL27[state]}</span></li>`;
}
function attendanceGroup47([role,title,kind,iconName],members,today,now){
 const rank=m=>{const st=shiftAvailability27(m,now);return isAvailable27(st)?0:st==='on_leave'?2:1;};
 const list=members.filter(m=>m.role===role).sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name));
 const on=list.filter(m=>isAvailable27(shiftAvailability27(m,now))).length;
 return `<div class="ft-shift-group ft-shift-group-${kind}"><h3><span class="ft-shift-group-icon">${icon47(iconName)}</span>${esc(title)} <span class="ft-shift-count">(${on}/${list.length} available)</span></h3>
  ${list.length?`<ul class="ft-shift-list">${list.map(m=>attendanceRow47(m,today,now)).join('')}</ul>`:`<p class="muted ft-shift-empty">No ${esc(title)} members assigned.</p>`}</div>`;
}

// Without TimeTracker attendance nobody is marked Available: clock-in and leave are unknown.
function engineerRow01(member){
 return `<li class="ft-shift-person is-unknown" data-shift-state="unknown"><span class="ft-shift-avatar">${avatar01(member)}<span class="ft-presence" aria-hidden="true"></span></span>
  <span class="ft-shift-person-text"><strong>${esc(member.name)}</strong><small class="ft-mono">Scheduled 06:00 – 18:00</small></span>
  <span class="ft-shift-state ${STATE_CLASS27.unknown}">${STATE_LABEL27.unknown}</span></li>`;
}
function rosterGroup01(title,kind,iconName,list){
 return `<div class="ft-shift-group ft-shift-group-${kind}"><h3><span class="ft-shift-group-icon">${icon47(iconName)}</span>${esc(title)} <span class="ft-shift-count">(${list.length})</span></h3>
  ${list.length?`<ul class="ft-shift-list">${list.map(m=>engineerRow01(m)).join('')}</ul>`:`<p class="muted ft-shift-empty">No ${esc(title.toLowerCase())} members assigned yet. A System Admin can assign them in Users &amp; Roles.</p>`}</div>`;
}
function directory01(title,list,live=false,now=Date.now()){
 return `<h3>${esc(title)}</h3>${list.length?`<ul class="ft-shift-directory">${list.map(m=>{const st=live?shiftAvailability27(m,now):'unknown',on=isAvailable27(st);return `<li>${avatar01(m,'sm')}<span>${esc(m.name)}</span><span class="ft-presence${on?' is-on':''}${st==='on_leave'?' is-leave':''}" aria-label="${esc(STATE_LABEL27[st])}" title="${esc(STATE_LABEL27[st])}"></span></li>`;}).join('')}</ul>`:'<p class="muted">None assigned.</p>'}`;
}

/** Shift Handover layout (reference design): shift bar, coverage notice, on-shift roster, directory, flagged tickets. */
export function renderShiftHandover01({roster,attendance=null,attendanceError='',shift,flaggedCount,flaggedHtml,queueHref,now=Date.now(),currentUserId=''}){
 const {l1,l2,callCenter}=engineers01(roster.members);
 const live=!!attendance;
 const members=live?attendance.members:[];
 const onShiftCount=live?members.filter(m=>isAvailable27(shiftAvailability27(m,now))).length:0;
 const onShift=live?SHIFT_GROUPS47.map(g=>attendanceGroup47(g,members,attendance.day,now)).join(''):
  rosterGroup01('L1 Support','l1','headset',l1)+rosterGroup01('L2 Escalation','l2','shield-check',l2)+rosterGroup01('Call Center','cc','phone',callCenter);
 const directory=live?SHIFT_GROUPS47.map(([role,title])=>directory01(title,members.filter(m=>m.role===role).sort((a,b)=>a.name.localeCompare(b.name)),true,now)).join(''):
  directory01('L1 Engineers',l1)+directory01('L2 Engineers',l2)+directory01('Call Center',callCenter);
 const source=!live?`<p class="ft-handover01-source is-fallback">${esc(attendanceError||'TimeTracker attendance is unavailable.')} Nobody is marked Available until TimeTracker clock-ins and leave can be read.</p>`:
  attendance.version===2?'<p class="ft-handover01-source">Live from TimeTracker. Available means clocked in, not on approved leave, and within the 9-hour shift or approved overtime.</p>':
  '<p class="ft-handover01-source is-partial">Live from TimeTracker clock-ins and approved overtime. Leave is not checked yet: the database still needs the Shift Handover v2 update.</p>';
 return `<section class="ft-handover01" aria-label="Shift Handover">
  <div class="ft-handover01-bar"><span class="ft-shift-pill">SHIFT A</span><span>${esc(shift.date)}</span><span class="ft-mono">06:00 – 18:00</span>
   <span class="ft-handover01-countdown">${icon47('clock')} ${shift.onShift?'Handover in':'Shift starts in'} <strong class="ft-mono" data-handover-countdown>${esc(shift.countdown)}</strong></span></div>
  <p class="ft-handover01-notice"><strong>No night shift coverage.</strong> Tickets resume next Shift A (06:00 – 18:00).</p>
  ${source}
  <div class="ft-handover01-grid">
   <section class="panel ft-handover01-onshift"><header><h2>On Shift Now</h2><span class="ft-shift-head-tools">${roster.canManage?`<button type="button" class="secondary ft-handover-manage" data-handover-manage>${icon47('user-cog')}Add / reassign / remove</button>`:''}<span class="ft-shift-active">${live?`${onShiftCount} available`:'Status unknown'}</span></span></header>${onShift}</section>
   <aside class="panel ft-handover01-directory"><h2>${live?'Team':'All Engineers'}</h2>${directory}</aside>
  </div>
  <section class="ft-handover01-flagged"><h2>Flagged for Handover <span class="ft-shift-count-badge">${Number(flaggedCount)||0}</span></h2>
   ${flaggedCount?flaggedHtml:`<div class="panel ft-handover01-clear"><p class="muted">No tickets flagged for handover. All clear.</p><a href="${esc(queueHref)}">Open ticket queue →</a></div>`}</section>
 </section>`;
}

// Normalize the authorized snapshot only once per mounted directory.
export function indexRoleMember01(member){
 return {member,name:member.name.toLowerCase(),email:String(member.email||'').toLowerCase()};
}

export function matchesRoleMember01({member,name,email},filter,query){
 if(query&&!name.includes(query)&&!email.includes(query))return false;
 if(filter==='assigned')return member.enabled;
 if(filter==='l1')return member.enabled&&member.role==='global_l1_support';
 if(filter==='l2')return member.enabled&&member.role==='local_l2_support';
 if(filter==='admin')return member.enabled&&member.role==='admin';
 if(filter==='none')return !member.enabled;
 return true;
}

/** System Admin role editor. Protected system admins and client-managed accounts are read-only. */
export function renderRoleConfiguration01(roster,actorId,{filter='all',search=''}={}){
 const q=search.trim().toLowerCase();
 const visible=filter==='all'&&!q?roster.members:
  roster.members.filter(m=>matchesRoleMember01(indexRoleMember01(m),filter,q));
 const {l1,l2,admins}=engineers01(roster.members);
 const row=m=>{
  const locked=!roster.canManage||m.protected||m.userId===actorId||m.clientManaged;
  const why=m.userId===actorId?'Your own account':m.protected?'Protected System Admin':m.clientManaged?'Client-managed account':'';
  const current=m.enabled?m.role:'';
  const control=locked?`<span class="ft-role-badge ft-role-${esc(current||'none')}">${esc(roleLabel01(current))}</span>${why?`<small class="muted">${esc(why)}</small>`:''}`:
   `<form class="ft-role-form" data-role-user="${esc(m.userId)}"><select name="role" aria-label="FuelTrans role for ${esc(m.name)}"><option value="" ${current?'':'selected'}>No access</option>${ROLE_OPTIONS01.map(([v,l])=>`<option value="${v}" ${v===current?'selected':''}>${esc(l)}</option>`).join('')}</select><button type="submit" class="secondary" disabled>Save</button></form>`;
  return `<tr data-role-member="${esc(m.userId)}"><td><span class="ft-role-person">${avatar01(m)}<span><strong>${esc(m.name)}</strong>${m.email?`<small>${esc(m.email)}</small>`:''}</span></span></td><td>${m.enabled?'<span class="ft-role-access is-on">Active</span>':'<span class="ft-role-access">No access</span>'}</td><td>${control}</td></tr>`;
 };
 const chip=(id,label,count)=>`<button type="button" class="ft-role-filter${filter===id?' is-active':''}" data-role-filter="${id}" aria-pressed="${filter===id}">${esc(label)}${count===undefined?'':` <span>${count}</span>`}</button>`;
 return `<section class="ft-roles01" aria-label="Role Configuration">
  <div class="ft-roles01-summary"><div class="stat-card"><small>System Admins</small><strong>${admins.length}</strong></div><div class="stat-card"><small>L1 Support</small><strong>${l1.length}</strong></div><div class="stat-card"><small>L2 Escalation</small><strong>${l2.length}</strong></div><div class="stat-card"><small>Workspace members</small><strong>${roster.members.length}</strong></div></div>
  ${roster.canManage?'':'<p class="notice">Only FuelTrans System Admins can change roles.</p>'}
  <div class="panel"><div class="ft-roles01-tools">${chip('all','All')}${chip('assigned','With access')}${chip('l1','L1',l1.length)}${chip('l2','L2',l2.length)}${chip('admin','Admins',admins.length)}${chip('none','No access')}
   <input type="search" id="ft-role-search" placeholder="Search name or email" value="${esc(search)}" aria-label="Search members"></div>
   <p class="muted">Members come from this APSYNTRA CRM workspace. Changes apply immediately and are recorded in Audit Logs. System Admins Lex and Lucky are protected.</p>
   <div class="table-wrap"><table class="ft-roles01-table"><thead><tr><th>Member</th><th>FuelTrans access</th><th>Role</th></tr></thead><tbody>${visible.map(row).join('')}<tr data-role-empty${visible.length?' hidden':''}><td colspan="3" class="empty">No members match this filter.</td></tr></tbody></table></div></div>
 </section>`;
}

/* CP-FT-UI-28: Shift Handover role manager (FuelTrans admins with CRM manage access).
   Add any active workspace member as L1 / L2 / Call Center, reassign, or remove from
   Shift Handover (role becomes the general internal "fueltrans" role, so FuelTrans
   access stays). System Admins always stay listed and cannot be changed here.
   Availability keeps coming from TimeTracker: this only changes who is listed. */
export const HANDOVER_ROLES28=Object.freeze([['global_l1_support','L1 Support'],['local_l2_support','L2 Escalation'],['call_center_specialist','Call Center']]);
export const HANDOVER_REMOVED_ROLE28='fueltrans';
export function handoverManageable28(member,currentUserId){
 return Boolean(member)&&!member.protected&&!member.clientManaged&&member.role!=='admin'&&member.userId!==currentUserId;
}
export function renderHandoverRoleManager28(roster,currentUserId){
 if(!roster?.canManage)return '';
 const byName=(a,b)=>a.name.localeCompare(b.name);
 const label=role=>(HANDOVER_ROLES28.find(r=>r[0]===role)||[])[1];
 const onHandover=m=>m.enabled&&HANDOVER_ROLES28.some(r=>r[0]===m.role);
 const candidates=roster.members.filter(m=>handoverManageable28(m,currentUserId)).sort(byName);
 const listed=roster.members.filter(onHandover).sort(byName);
 const admins=roster.members.filter(m=>m.enabled&&m.role==='admin').sort(byName);
 const roleOptions=current=>HANDOVER_ROLES28.map(([v,t])=>`<option value="${v}" ${v===current?'selected':''}>${t}</option>`).join('');
 const row=m=>{
  const editable=handoverManageable28(m,currentUserId);
  return `<li class="ft-hrm-row" data-hrm-user="${esc(m.userId)}">${avatar01(m,'sm')}<span class="ft-hrm-name"><strong>${esc(m.name)}</strong><small>${esc(label(m.role)||'')}</small></span>
   ${editable?`<label class="ft-hrm-inline"><span class="ft-visually-hidden">Role for ${esc(m.name)}</span><select data-hrm-reassign="${esc(m.userId)}">${roleOptions(m.role)}</select></label>
   <button type="button" class="secondary ft-hrm-remove" data-hrm-remove="${esc(m.userId)}">${icon47('user-minus')}Remove</button>`:'<small class="muted">Managed elsewhere</small>'}</li>`;
 };
 return `<dialog class="ft-hrm" id="ft-handover-roles" aria-labelledby="ft-hrm-title">
  <div class="ft-hrm-inner">
   <header><div><h2 id="ft-hrm-title">Shift Handover roles</h2><p class="muted">Changes apply immediately. Available / Not clocked in still comes from each person's TimeTracker log.</p></div>
    <button type="button" class="ft-hrm-close" data-hrm-close aria-label="Close">${icon47('x')}</button></header>
   <form class="ft-hrm-add" data-hrm-add>
    <h3>Add or reassign an employee</h3>
    <div class="ft-hrm-add-row">
     <label><span>Employee</span><select name="userId" required><option value="">Choose a workspace member…</option>${candidates.map(m=>`<option value="${esc(m.userId)}">${esc(m.name)}${m.enabled&&m.role?` — ${esc(label(m.role)||roleLabel01(m.role))}`:' — not in FuelTrans'}</option>`).join('')}</select></label>
     <label><span>Role</span><select name="role" required>${roleOptions('local_l2_support')}</select></label>
     <button type="submit">${icon47('user-plus')}Assign</button>
    </div>
   </form>
   <h3>On Shift Handover (${listed.length})</h3>
   ${listed.length?`<ul class="ft-hrm-list">${listed.map(row).join('')}</ul>`:'<p class="muted">Nobody is assigned yet.</p>'}
   <h3>System Admins (always shown)</h3>
   <ul class="ft-hrm-list">${admins.map(m=>`<li class="ft-hrm-row">${avatar01(m,'sm')}<span class="ft-hrm-name"><strong>${esc(m.name)}</strong><small>System Admin</small></span></li>`).join('')}</ul>
   <p class="ft-hrm-feedback" role="status" data-hrm-feedback></p>
  </div>
 </dialog>`;
}
