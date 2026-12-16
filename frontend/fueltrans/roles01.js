// CP-FT-ROLES-01: FuelTrans Support role configuration and Shift Handover roster.
// The roster comes from public.fueltrans_role_roster_v1 (Supabase); profile
// pictures are the members' APSYNTRA CRM avatars (profiles.avatar_path),
// hydrated by the host with short-lived signed URLs. Initials are the fallback.
import {registeredRoleName} from '../registered-role-name.js';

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
  admins:active.filter(m=>m.role==='admin').sort(byName)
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

function engineerRow01(member,onShift){
 return `<li class="ft-shift-person"><span class="ft-shift-avatar">${avatar01(member)}<span class="ft-presence${onShift?' is-on':''}" aria-hidden="true"></span></span>
  <span class="ft-shift-person-text"><strong>${esc(member.name)}</strong><small class="ft-mono">06:00 – 18:00</small></span>
  <span class="ft-shift-state${onShift?' is-available':''}">${onShift?'Available':'Off shift'}</span></li>`;
}
function rosterGroup01(title,kind,list,onShift){
 return `<div class="ft-shift-group ft-shift-group-${kind}"><h3><span class="ft-shift-group-icon" aria-hidden="true">${kind==='l1'?'🎧':'🛡'}</span>${esc(title)} <span class="ft-shift-count">(${list.length})</span></h3>
  ${list.length?`<ul class="ft-shift-list">${list.map(m=>engineerRow01(m,onShift)).join('')}</ul>`:`<p class="muted ft-shift-empty">No ${esc(title.toLowerCase())} engineers assigned yet. A System Admin can assign them in Users &amp; Roles.</p>`}</div>`;
}
function directory01(title,list){
 return `<h3>${esc(title)}</h3>${list.length?`<ul class="ft-shift-directory">${list.map(m=>`<li>${avatar01(m,'sm')}<span>${esc(m.name)}</span><span class="ft-presence is-on" aria-label="Active"></span></li>`).join('')}</ul>`:'<p class="muted">None assigned.</p>'}`;
}

/** Shift Handover layout (reference design): shift bar, coverage notice, on-shift roster, directory, flagged tickets. */
export function renderShiftHandover01({roster,shift,flaggedCount,flaggedHtml,queueHref}){
 const {l1,l2}=engineers01(roster.members);
 const onShiftCount=shift.onShift?l1.length+l2.length:0;
 return `<section class="ft-handover01" aria-label="Shift Handover">
  <div class="ft-handover01-bar"><span class="ft-shift-pill">☀ SHIFT A</span><span>${esc(shift.date)}</span><span class="ft-mono">06:00 – 18:00</span>
   <span class="ft-handover01-countdown"><span aria-hidden="true">◷</span> ${shift.onShift?'Handover in':'Shift starts in'} <strong class="ft-mono" data-handover-countdown>${esc(shift.countdown)}</strong></span></div>
  <p class="ft-handover01-notice"><strong>No night shift coverage.</strong> Tickets resume next Shift A (06:00 – 18:00).</p>
  <div class="ft-handover01-grid">
   <section class="panel ft-handover01-onshift"><header><h2>On Shift Now</h2><span class="ft-shift-active">${onShiftCount} active</span></header>
    ${rosterGroup01('L1 Support','l1',l1,shift.onShift)}${rosterGroup01('L2 Escalation','l2',l2,shift.onShift)}</section>
   <aside class="panel ft-handover01-directory"><h2>All Engineers</h2>${directory01('L1 Engineers',l1)}${directory01('L2 Engineers',l2)}</aside>
  </div>
  <section class="ft-handover01-flagged"><h2><span aria-hidden="true">⚑</span> Flagged for Handover <span class="ft-shift-count-badge">${Number(flaggedCount)||0}</span></h2>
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

// Removal disables the membership but keeps its previous role in the database.
export function confirmedRole01(data,workspaceId,userId,next){
 if(data?.contract!=='fueltrans-role-assign-v1'||data.workspaceId!==workspaceId||
    data.userId!==userId||data.enabled!==(next!==null)||(next!==null&&data.role!==next)||
    typeof data.updatedAt!=='string'||!Number.isFinite(Date.parse(data.updatedAt))){
  throw Error('The server did not confirm this role change. Refresh to check current access.');
 }
 return {role:data.role,enabled:data.enabled,status:data.enabled?'active':'inactive',updatedAt:data.updatedAt};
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
  return `<tr data-role-member="${esc(m.userId)}"><td><span class="ft-role-person">${avatar01(m)}<span><strong>${esc(m.name)}</strong>${m.email?`<small>${esc(m.email)}</small>`:''}</span></span></td><td>${m.enabled?'<span class="ft-role-access is-on">Active</span>':'<span class="ft-role-access">No access</span>'}</td><td>${control}<small data-role-result role="status" hidden></small></td></tr>`;
 };
 const chip=(id,label,count)=>`<button type="button" class="ft-role-filter${filter===id?' is-active':''}" data-role-filter="${id}" aria-pressed="${filter===id}">${esc(label)}${count===undefined?'':` <span>${count}</span>`}</button>`;
 return `<section class="ft-roles01" aria-label="Role Configuration">
  <div class="ft-roles01-summary"><div class="stat-card"><small>System Admins</small><strong data-role-total="admins">${admins.length}</strong></div><div class="stat-card"><small>L1 Support</small><strong data-role-total="l1">${l1.length}</strong></div><div class="stat-card"><small>L2 Escalation</small><strong data-role-total="l2">${l2.length}</strong></div><div class="stat-card"><small>Workspace members</small><strong>${roster.members.length}</strong></div></div>
  ${roster.canManage?'':'<p class="notice">Editing requires both FuelTrans System Admin and CRM management access.</p>'}
  <div class="panel"><div class="ft-roles01-tools">${chip('all','All')}${chip('assigned','With access')}${chip('l1','L1',l1.length)}${chip('l2','L2',l2.length)}${chip('admin','Admins',admins.length)}${chip('none','No access')}
   <input type="search" id="ft-role-search" placeholder="Search name or email" value="${esc(search)}" aria-label="Search members"></div>
   <p class="muted">Members come from this APSYNTRA CRM workspace. Changes apply immediately and are recorded in Audit Logs. Your account, protected admins and client-managed accounts are read-only.</p>
   <p class="muted" data-role-count aria-live="polite"></p>
   <p data-role-notice role="status" hidden></p>
   <div class="table-wrap"><table class="ft-roles01-table"><thead><tr><th>Member</th><th>FuelTrans access</th><th>Role</th></tr></thead><tbody>${visible.map(row).join('')}<tr data-role-empty${visible.length?' hidden':''}><td colspan="3" class="empty">No members match this filter.</td></tr></tbody></table></div></div>
 </section>`;
}
