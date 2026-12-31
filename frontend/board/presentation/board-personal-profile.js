import {lucideMarkup} from '../../lucide-icons.js';
import {avatarImageMarkup,mountAvatarImages,prepareAvatarImage} from '../../profile-avatar.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=16)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${lucideMarkup(name)}</svg>`;
export const statuses=[
 ['in_office','Clear status','check','Remove your visible working status'],
 ['working_from_home','Working from home','house','Indicate to others you are working from home'],
 ['out_sick','Out sick','plus','Indicate to others you are out sick'],
 ['on_break','On break','coffee','Indicate to others you are on break'],
 ['out_of_office','Out of office','minus','Indicate to others you are out of the office'],
 ['working_outside','Working outside','cloud','Indicate to others you are working outside'],
 ['family_time','Family time','heart','Indicate to others you are in family time'],
 ['do_not_disturb','Do not disturb','bell-off','Indicate to others you are in do not disturb. Notification delivery preferences are unchanged.']
];
export const tones={rose:'#d92861',green:'#049966',plum:'#8d50bb',indigo:'#5852b8',navy:'#292b51',sky:'#168bb5',amber:'#dd811a',gold:'#a67b00',blue:'#007cc8',coral:'#d45467',pink:'#ca237c',red:'#c44153',gray:'#707786',azure:'#437bd0',berry:'#a23259',forest:'#087550',orchid:'#b747a0',teal:'#16778d',orange:'#cb5b22',lime:'#638c16',ocean:'#22518d'};
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const timeValid=v=>typeof v==='string'&&/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);
export const validWeek=w=>Array.isArray(w)&&w.length===7&&w.every(d=>d===null||(d&&Object.keys(d).length===2&&timeValid(d.start)&&timeValid(d.end)&&d.start<d.end));
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
export const weekCapacity=w=>validWeek(w)?w.reduce((total,d)=>total+(d?mins(d.end)-mins(d.start):0),0):null;
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>='1900-01-01'&&d<='9999-12-31'&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export const validPtoRange=(start,end)=>validDate(start)&&validDate(end)&&end>=start&&(Date.parse(end)-Date.parse(start))/86400000<=365;
export const statusRangeValid=(start,end)=>(start===null&&end===null)||validPtoRange(start,end);
export const orderedRange=(a,b)=>a<=b?[a,b]:[b,a];
export const manilaToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function effectiveStatus(status,start,end,today=manilaToday()){
 return start&&end&&(today<start||today>end)?'in_office':status;
}
export const statusScheduleSupported=r=>!!r&&Object.hasOwn(r,'statusStart')&&Object.hasOwn(r,'statusEnd')&&typeof r.hideOnline==='boolean';
const validStatusSchedule=r=>!Object.hasOwn(r,'statusStart')&&!Object.hasOwn(r,'statusEnd')&&!Object.hasOwn(r,'hideOnline')||statusScheduleSupported(r)&&statusRangeValid(r.statusStart,r.statusEnd)&&(r.status!=='in_office'||r.statusStart===null);
export const validAvailability=(r,actor,workspace,year)=>r?.contract==='apsyntra-profile-availability-v1'&&r.actorId===actor&&r.workspaceId===workspace&&r.year===year&&Number.isSafeInteger(r.revision)&&r.revision>=0&&statuses.some(s=>s[0]===r.status)&&validStatusSchedule(r)&&Object.hasOwn(tones,r.theme)&&validWeek(r.week)&&Array.isArray(r.pto)&&r.pto.every(p=>typeof p.id==='string'&&/^[0-9a-f-]{36}$/i.test(p.id)&&typeof p.name==='string'&&validPtoRange(p.start,p.end)&&p.days===(Date.parse(p.end)-Date.parse(p.start))/86400000+1&&p.type==='personal'&&p.start<=year+'-12-31'&&p.end>=year+'-01-01');
const validDetails=(r,actor,workspace)=>r?.contract==='apsyntra-own-profile-details-v1'&&r.actorId===actor&&r.workspaceId===workspace&&Number.isSafeInteger(r.revision)&&Array.isArray(r.teams)&&r.teams.every(t=>typeof t==='string');
// Editing one field must preserve the other signed personal details.
export function detailChange(details,key,value){
 const next={phone:details.phone??null,mobile:details.mobile??null,location:details.location??null,birthMonth:details.birthMonth??null,birthDay:details.birthDay??null,workAnniversary:details.workAnniversary??null};
 if(['phone','mobile','location'].includes(key)){if(value.length>(key==='location'?120:40)||/[\u0000-\u001f\u007f<>]/u.test(value))return null;next[key]=value||null;}
 else if(key==='birthday'||key==='anniversary'){
  if(value&&!validDate(value))return null;
  if(key==='birthday'){next.birthMonth=value?Number(value.slice(5,7)):null;next.birthDay=value?Number(value.slice(8,10)):null;}
  else next.workAnniversary=value||null;
 }else return null;
 return next;
}
// in_office is the existing signed neutral/reset value, not a visible badge.
export const activeStatusOf=id=>statuses.slice(1).find(s=>s[0]===id)||null;
const crmRoles=Object.freeze({admin:'CRM Admin',supervisor:'CRM Supervisor',employee:'CRM Employee',viewer:'CRM Viewer'});
export const crmRoleLabel=role=>typeof role==='string'&&Object.hasOwn(crmRoles,role)?crmRoles[role]:null;
export function verifiedCreatorPresence(raw,subject,workspace){
 if(!raw||raw.subjectId!==subject||raw.workspaceId!==workspace||!Object.hasOwn(tones,raw.theme)||!statuses.some(s=>s[0]===raw.status))return null;
 const result={status:raw.status,theme:raw.theme,crmRole:crmRoleLabel(raw.crmRole)?raw.crmRole:null};
 if(Object.hasOwn(raw,'headline')&&(raw.headline===null||typeof raw.headline==='string'&&raw.headline.length<=80&&!/[\u0000-\u001f\u007f<>]/u.test(raw.headline))&&Number.isSafeInteger(raw.headlineRevision)&&raw.headlineRevision>=0){
  result.headline=raw.headline;result.headlineRevision=raw.headlineRevision;
 }
 if(raw.online===true||raw.online===false)result.online=raw.online;
 return result;
}
const displayDate=d=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const textInput=(label,key,value,placeholder,type='text')=>`<label class="bp-field"><span>${label}</span><input name="${key}" type="${type}" value="${esc(value)}" placeholder="${placeholder}" maxlength="160" autocomplete="off"></label>`;
const button=(label,action,extra='')=>`<button type="button" data-bp-action="${action}" ${extra}>${label}</button>`;

// The stylesheet is scoped to the profile overlay. Keep it in the document
// across modal lifetimes so a reopened profile cannot paint unstyled while
// the cached CSS is being requested again. Retry after a failed load.
let profileStylesReady=null;
function ensureProfileStyles(){
 if(profileStylesReady)return profileStylesReady;
 const link=document.createElement('link');
 link.rel='stylesheet';
 link.href=new URL('./board-personal-profile.css?v=16',import.meta.url).href;
 link.dataset.bpStyles='true';
 profileStylesReady=new Promise((resolve,reject)=>{
  link.addEventListener('load',()=>resolve(),{once:true});
  link.addEventListener('error',()=>{
   link.remove();profileStylesReady=null;
   reject(new Error('Profile styles could not be loaded.'));
  },{once:true});
 });
 document.head.append(link);
 return profileStylesReady;
}

export function mountBoardPersonalProfile(host,{profile,actor,workspace,authorized,api,avatarClient,avatarSaved,avatarBusy=()=>{},exploreTeams,accountSettings,close}){
 const own=profile.self===true&&profile.id===actor;
 let details=null,availability=null,presence=null,year=new Date().getFullYear(),tab='personal',busy=false,disposed=false,menu='',nested='',requestId=null;
 let editing='',editingWeek=false, photo=profile.avatarPath||null,detailError='',availabilityError='',notice='',error=false;
 let displayName=profile.name,loaded=false,pointerOutside=false,calendar=null;
 const initial=()=>displayName.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
 const current=()=>!disposed&&host.isConnected&&authorized();
 const shell=document.createElement('section');shell.className='bp-dialog';shell.setAttribute('role','dialog');shell.setAttribute('aria-modal','true');shell.setAttribute('aria-labelledby','bp-title');
 host.append(shell);
 const events=new AbortController(),on=(name,fn)=>host.addEventListener(name,fn,{signal:events.signal});
 function note(message,isError=false){notice=message;error=isError;const target=shell.querySelector('.bp-notice');if(target){target.textContent=message;target.classList.toggle('bp-error',isError);}}
 function verify(r,y=year){if(!validAvailability(r,actor,workspace,y))throw Error('The signed availability response could not be verified.');return r;}
 const verifyDetails=r=>{if(!validDetails(r,actor,workspace))throw Error('The signed personal details response could not be verified.');return r;};
 function avatarMarkup(){
  const initialText=initial(),tone=availability?.theme||presence?.theme||'rose';
  return `<span class="bp-avatar-image" style="--bp-avatar:${tones[tone]||tones.rose}">${photo?avatarImageMarkup(initialText,{path:photo,userId:profile.id}):esc(initialText)}</span>`;
 }
 const statusButton=(s)=>button(`<span class="bp-symbol">${icon(s[2],14)}</span><span>${esc(s[1])}</span>${availability?.status===s[0]?'<span class="bp-check">'+icon('check')+'</span>':''}`, 'status',`data-value="${s[0]}" data-bp-tip="${esc(s[3])}" aria-description="${esc(s[3])}" aria-pressed="${availability?.status===s[0]}"`);
 const clearStatusButton=()=>button('Clear status','status','data-value="in_office" class="bp-clear-status"');
 function statusList(){
  return statuses.slice(1).map(statusButton).join('')+(activeStatusOf(availability?.status)?'<div class="bp-menu-divider" role="separator"></div>'+clearStatusButton():'');
 }
 function statusBadge(){
  const s=activeStatusOf(own?effectiveStatus(availability?.status,availability?.statusStart,availability?.statusEnd):presence?.status);
  if(!s)return '';
  const glyph=icon(s[2],20);
  return own?button(glyph,'status-badge',`class="bp-status-badge" data-status="${s[0]}" aria-label="Working status: ${esc(s[1])}. Change status" aria-expanded="${menu==='status'}" aria-haspopup="true"`):
   `<span class="bp-status-badge" data-status="${s[0]}" role="img" aria-label="${esc(s[1])}" title="${esc(s[1])}">${glyph}</span>`;
 }
 function displayRole(){
  // The self fallback is supplied from the validated signed role snapshot; a
  // board membership role is never used as a proxy for a CRM role.
  const label=crmRoleLabel(presence?.crmRole)||(own?crmRoleLabel(profile.crmRole):null);
  return label?`<span class="bp-role" aria-label="${esc(label)}">${esc(label)}</span>`:'';
 }
 const personalFields={
  name:{label:'Display name',placeholder:'Enter your name',type:'text',max:80},
  headline:{label:'Profile headline',placeholder:'Add a profile headline',type:'text',max:80},
  phone:{label:'Phone',symbol:'smartphone',placeholder:'Add a phone',type:'tel',max:40},
  mobile:{label:'Mobile phone',symbol:'smartphone',placeholder:'Add a mobile phone',type:'tel',max:40},
  location:{label:'Location',symbol:'map-pin',placeholder:'Add a location',type:'text',max:120},
  birthday:{label:'Birthday',symbol:'gift',placeholder:'Add a birthday',type:'date'},
  anniversary:{label:'Work anniversary',symbol:'calendar',placeholder:'Add a work anniversary',type:'date'}
 };
 const fallbackHeadline=()=>details?.jobTitle||details?.department||profile.department||'';
 const fieldValue=key=>key==='name'?displayName:key==='headline'?(presence?.headline??fallbackHeadline()):
  key==='birthday'?(details.birthMonth&&details.birthDay?'2000-'+String(details.birthMonth).padStart(2,'0')+'-'+String(details.birthDay).padStart(2,'0'):''):
  key==='anniversary'?(details.workAnniversary||''):(details[key]||'');
 const canEdit=key=>own&&loaded&&(key==='name'?typeof api.rename==='function':key==='headline'?typeof api.headline==='function'&&Number.isSafeInteger(presence?.headlineRevision):!!details);
 function inlineField(key){
  const f=personalFields[key],value=fieldValue(key);
  const shown=value?(key==='birthday'?new Intl.DateTimeFormat(undefined,{month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):key==='anniversary'?displayDate(value):value):f.placeholder;
  if(!canEdit(key))return esc(value);
  const date=f.type==='date';
  if(editing===key)return `<form data-bp-form="detail" data-key="${key}" class="bp-inline-editor ${date?'bp-date-editor':''}"><input id="bp-edit-${key}" name="value" aria-label="${f.label}" type="${f.type}" value="${esc(value)}" placeholder="${f.placeholder}" ${date?'min="1900-01-01" max="9999-12-31" data-aps-input-native':'maxlength="'+f.max+'" autocomplete="off"'}></form>`;
  return button(esc(shown),'edit-detail',`id="bp-edit-${key}" class="bp-edit-value ${date?'bp-date-value':''} ${value?'':'bp-placeholder'}" data-value="${key}" aria-label="Edit ${f.label}"`);
 }
 function detailField(key){
  const f=personalFields[key];
  return `<div class="bp-detail-field"><label for="bp-edit-${key}">${icon(f.symbol)} ${f.label}</label>${inlineField(key)}</div>`;
 }
 function submenuMarkup(){
  if(nested==='themes')return `<div class="bp-submenu bp-swatches" aria-label="Avatar theme">${Object.entries(tones).map(([key,color])=>button(availability?.theme===key?icon('check',16):'','theme',`data-value="${key}" style="--bp-swatch:${color}" aria-label="${key}" data-bp-tip="${key}" aria-pressed="${availability?.theme===key}"`)).join('')}</div>`;
  if(nested==='statuses')return `<div class="bp-submenu bp-status-list" aria-label="Working status">${statusList()}</div>`;
  return '';
 }
 function menus(){
  if(!own)return '';
  if(menu==='status'&&availability&&activeStatusOf(availability.status))return `<div class="bp-menu bp-status-list bp-status-direct" data-bp-menu="status" aria-label="Working status">${statusList()}</div>`;
  if(menu!=='avatar')return '';
  const row=(id,label,action)=>`<div class="bp-menu-row" data-bp-submenu="${id}">${button(label+'<span class="bp-menu-arrow">'+icon('chevron-right')+'</span>',action,'aria-expanded="'+(nested===id)+'"')}${nested===id?submenuMarkup():''}</div>`;
  return `<div class="bp-menu" data-bp-menu="avatar" aria-label="Profile picture actions">${button(photo?icon('pencil')+' Change profile picture':icon('upload')+' Upload a profile picture','photo')}
  ${photo?button(icon('trash-2')+' Remove profile picture','remove-photo'):'<span tabindex="0" class="bp-disabled" data-bp-tip="No profile picture to remove" aria-label="No profile picture to remove" aria-disabled="true">'+icon('trash-2')+' Remove profile picture</span>'}
  ${!photo?row('themes',icon('palette')+' Change avatar theme','theme-menu'):''}
  <div class="bp-menu-divider"></div>${row('statuses',icon('briefcase')+' Working status','status-menu')}</div>`;
 }
 function personal(){
  const contact=own?(details?`<div class="bp-contacts"><div class="bp-detail-field"><strong>${icon('mail')} Email</strong><div class="bp-email">${esc(profile.email||'Not available')}</div></div>${['phone','mobile','location'].map(detailField).join('')}</div>`:`<div><p>${esc(detailError||'Loading personal information…')}</p>${detailError?button('Retry','retry'):''}</div>`):'';
  return `<div class="bp-grid bp-personal ${own&&details?'':'bp-grid-loading'}"><div class="bp-identity"><div class="bp-person"><div class="bp-avatar-wrap"><div class="bp-avatar-anchor">${own?button(avatarMarkup()+'<span class="bp-avatar-hover">'+icon('user-plus',32)+'<span>Change profile picture</span></span>','avatar','class="bp-avatar-button" aria-expanded="'+(menu==='avatar')+'" aria-label="Profile picture options"'):avatarMarkup()}${statusBadge()}</div>${menus()}</div>
    <div class="bp-identity-copy"><div class="bp-name" role="heading" aria-level="3">${inlineField('name')}</div><div class="bp-headline">${inlineField('headline')}</div>${displayRole()}${!own&&presence?.online===true?'<span class="bp-online" aria-label="Recently active in Boards"><span></span> Recently active in Boards</span>':''}</div></div>${contact}</div>
    ${own?(details?`<section class="bp-card bp-dates">${['birthday','anniversary'].map(detailField).join('')}</section>
    <section class="bp-card bp-teams"><h4>My teams</h4>${details.teams.length?`<ul>${details.teams.map(t=>`<li><span class="bp-team-icon" aria-hidden="true">${esc(t.slice(0,1).toUpperCase())}</span>${esc(t)}</li>`).join('')}</ul>`:'<p>No teams assigned.</p>'}${button('Explore teams','teams','class="bp-secondary"')}</section>`:''):'<p class="bp-muted">Only board-visible profile information is shown. Personal contact details and time off are private.</p>'}</div>`;
 }
 function schedule(){
  if(!availability)return `<p>${esc(availabilityError||'Loading schedule…')}</p>${availabilityError?button('Retry','retry'):''}`;
  const cap=weekCapacity(availability.week);
  return `<div class="bp-section-head bp-schedule-intro"><div><h3>Schedule</h3><p>Personal planning hours and time off. These do not submit HR leave or change attendance or payroll.</p></div>${button(icon('plus')+' Add time off','pto','class="bp-primary"')}</div>
  <div class="bp-section-head"><h4>${icon('clock')} Working days and hours</h4><span>Weekly capacity: ${availability.week.some(Boolean)?Math.floor(cap/60)+'h '+cap%60+'m':'Not set'}</span></div>
  ${editingWeek?`<form data-bp-form="week"><div class="bp-week">${days.map((d,i)=>`<fieldset><legend>${d}</legend><label><input type="checkbox" name="day${i}" ${availability.week[i]?'checked':''}> Working day</label><label>From<input type="time" name="start${i}" value="${availability.week[i]?.start||''}" ${availability.week[i]?'':'disabled'}></label><label>To<input type="time" name="end${i}" value="${availability.week[i]?.end||''}" ${availability.week[i]?'':'disabled'}></label></fieldset>`).join('')}</div><button class="bp-secondary" type="submit">Save working hours</button>${button('Cancel','cancel-week')}</form>`:`<div class="bp-week-summary">${days.map((d,i)=>`<div><strong>${d}</strong><span>${availability.week[i]?esc(availability.week[i].start+' – '+availability.week[i].end):'Not set'}</span></div>`).join('')}</div>${button(icon('pencil',14)+' Edit working hours','edit-week','class="bp-secondary"')}`}
  <div class="bp-section-head bp-year"><h4>${icon('calendar',18)} Time off · ${year}</h4><div>${button(icon('chevron-left'),'year','data-value="-1" aria-label="Previous year" data-bp-tip="Previous year" '+(year===1900?'disabled':''))}${button(icon('chevron-right'),'year','data-value="1" aria-label="Next year" data-bp-tip="Next year" '+(year===9999?'disabled':''))}</div></div>
  <div class="bp-table-scroll"><table><thead><tr><th>Name</th><th>Dates</th><th>Days</th><th>Type</th><th><span class="bp-sr">Actions</span></th></tr></thead><tbody>${availability.pto.length?availability.pto.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(displayDate(p.start))} – ${esc(displayDate(p.end))}</td><td>${p.days}</td><td>Personal time off</td><td>${button('Remove','remove-pto',`data-id="${esc(p.id)}" class="bp-secondary" aria-label="Remove ${esc(p.name)}"`)}</td></tr>`).join(''):'<tr><td colspan="5">There is no time off for this year.</td></tr>'}</tbody></table></div><small>Days are inclusive calendar days.</small>`;
 }
 const months=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat(undefined,{month:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2027,i,1))));
 function calendarMarkup(){
  if(!calendar)return '';
  const {y,m,anchor,hover}=calendar,first=new Date(Date.UTC(y,m,1)),offset=first.getUTCDay();
  const [lo,hi]=anchor?orderedRange(anchor,hover||anchor):[availability.statusStart,availability.statusEnd];
  const dates=Array.from({length:42},(_,i)=>new Date(Date.UTC(y,m,1-offset+i)));
  return `<section class="bp-range-calendar" aria-label="Choose status date range"><div class="bp-calendar-head"><label class="bp-sr" for="bp-range-month">Month</label><select id="bp-range-month" data-bp-calendar="month">${months.map((name,i)=>`<option value="${i}" ${i===m?'selected':''}>${esc(name)}</option>`).join('')}</select><label class="bp-sr" for="bp-range-year">Year</label><input id="bp-range-year" data-bp-calendar="year" type="number" min="1900" max="9999" value="${y}" aria-label="Year">${button(icon('chevron-left'),'range-month','data-value="-1" aria-label="Previous month" '+(y===1900&&m===0?'disabled':''))}${button(icon('chevron-right'),'range-month','data-value="1" aria-label="Next month" '+(y===9999&&m===11?'disabled':''))}</div>
  <div class="bp-calendar-days">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>`<span class="bp-calendar-weekday">${d}</span>`).join('')}${dates.map(d=>{
   const iso=d.toISOString().slice(0,10),valid=validDate(iso),inRange=lo&&hi&&iso>=lo&&iso<=hi,edge=iso===lo||iso===hi;
   return button(String(d.getUTCDate()),'range-day',`data-value="${iso}" class="bp-day ${d.getUTCMonth()!==m?'bp-other-month':''} ${inRange?'bp-in-range':''} ${edge?'bp-range-edge':''}" aria-label="${valid?esc(displayDate(iso)):'Unavailable'}" aria-pressed="${Boolean(inRange)}" ${iso===manilaToday()?'aria-current="date"':''} ${valid?'':'disabled'}`);
  }).join('')}</div><div class="bp-calendar-footer"><span aria-live="polite">${anchor?'Choose an end date':'Choose a start date'}</span>${button('Cancel','range-cancel')}${availability.statusStart?button('Clear dates','range-clear'):''}</div></section>`;
 }
 function paintRange(hover){
  if(!calendar?.anchor||!validDate(hover))return;
  calendar.hover=hover;
  const [lo,hi]=orderedRange(calendar.anchor,hover);
  shell.querySelectorAll('.bp-day').forEach(el=>{
   const d=el.dataset.value,selected=d>=lo&&d<=hi;
   el.classList.toggle('bp-in-range',selected);el.classList.toggle('bp-range-edge',d===calendar.anchor);
   el.setAttribute('aria-pressed',String(selected));
  });
 }
 function working(){
  if(!availability)return `<h3>Working status</h3><p>${esc(availabilityError||'Loading working status…')}</p>${availabilityError?button('Retry','retry'):''}`;
  const supported=statusScheduleSupported(availability)&&typeof api.status==='function',away=availability.status!=='in_office';
  const range=availability.statusStart?displayDate(availability.statusStart)+' – '+displayDate(availability.statusEnd):'Choose dates (optional)';
  return `<section class="bp-work-status"><h3>Working status</h3><p class="bp-muted">Let teammates know your availability in Boards.</p>
   <div class="bp-working" role="radiogroup" aria-label="Working status">${statuses.map(s=>button(`<span class="bp-radio" aria-hidden="true"></span><span>${s[0]==='in_office'?'In the office':esc(s[1])}</span>${s[0]==='in_office'?'':'<span class="bp-symbol">'+icon(s[2],12)+'</span>'}`,'status',`role="radio" aria-checked="${availability.status===s[0]}" tabindex="${availability.status===s[0]?0:-1}" data-value="${s[0]}" data-bp-tip="${esc(s[3])}" aria-description="${esc(s[3])}"`)).join('')}</div>
   <div class="bp-status-settings"><div class="bp-date-range">${button(esc(range)+icon('calendar',16),'range-toggle',`class="bp-range-trigger" aria-label="Status date range: ${esc(range)}" aria-expanded="${!!calendar}" ${supported&&away?'':'disabled'}`)}${calendarMarkup()}</div>
   ${supported?'':'<small>Scheduled status requires the updated signed profile service.</small>'}
   <label class="bp-status-checkbox bp-unavailable"><input type="checkbox" disabled> Disable email and mobile notifications while not in the office</label><small class="bp-status-help">Boards does not currently provide an email or mobile notification delivery service. In-app notifications are unchanged.</small>
   <div class="bp-activity-settings"><h4>User activity indication</h4><label class="bp-status-checkbox"><input type="checkbox" data-bp-hide-online ${availability.hideOnline?'checked':''} ${supported?'':'disabled'}> Hide my Boards activity (also hides other users’ activity from me)</label><small class="bp-status-help">Applies to recent Boards activity, not working status or attendance.</small></div></div></section>`;
 }
 function popup(){
  if(menu==='photo')return `<div class="bp-popup"><section class="bp-photo-popup" role="dialog" aria-modal="true" aria-labelledby="bp-photo-title">${button(icon('x',18),'cancel-popup','class="bp-photo-close" aria-label="Close" data-bp-tip="Close"')}<div class="bp-photo-content"><header><h3 id="bp-photo-title">Change profile picture</h3></header><p>Help your team members identify you easily.</p><div class="bp-photo-preview">${avatarMarkup()}</div><input class="bp-photo-file" hidden name="image" type="file" accept="image/jpeg,image/png,image/webp">${button(icon('upload')+' Upload image','choose-photo','class="bp-primary"')}</div></section></div>`;
  if(menu==='pto')return `<div class="bp-popup"><section role="dialog" aria-modal="true" aria-labelledby="bp-pto-title"><header><h3 id="bp-pto-title">Add PTO</h3>${button(icon('x',20),'cancel-popup','aria-label="Close" data-bp-tip="Close"')}</header><p>Select dates for your personal time off.</p><form data-bp-form="pto">${textInput('Name','name','Personal time off','Name')}<label class="bp-field"><span>Start date</span><input required name="start" type="date" min="1900-01-01" max="9999-12-31" data-aps-input-native></label><label class="bp-field"><span>End date</span><input required name="end" type="date" min="1900-01-01" max="9999-12-31" data-aps-input-native></label><p class="bp-muted">Recorded for availability only, not a leave approval.</p><footer>${button('Cancel','cancel-popup')}<button class="bp-primary" type="submit">Add</button></footer></form></section></div>`;
  return '';
 }
 function render(focus){
  if(!current())return;
  const tabs=[['personal','Personal info','user'],['schedule','Schedule','calendar'],['working','Working status','briefcase']];
  shell.innerHTML=`<header class="bp-header"><h2 id="bp-title">Profile</h2>${button(icon('x',20),'close','class="bp-close" aria-label="Close" data-bp-tip="Close"')}</header>
  <div class="bp-layout ${own?'':'bp-readonly'}">${own?`<nav class="bp-tabs" aria-label="Profile sections">${tabs.map(([key,label,symbol])=>button(icon(symbol)+label,'tab',`data-value="${key}" aria-current="${tab===key?'page':'false'}"`)).join('')}
  ${button(icon('bell')+' Notifications','notifications')}${button(icon('settings')+' Account settings','account')}${button(icon('lock')+' Password','password')}</nav>`:''}
  <div class="bp-body">${tab==='schedule'?schedule():tab==='working'?working():personal()}</div></div><div class="bp-notice ${error?'bp-error':''}" role="status" aria-live="polite">${esc(notice)}</div>${popup()}`;
  if(menu==='photo'||menu==='pto'){const pop=shell.querySelector('.bp-popup');for(const child of shell.children)if(child!==pop&&child!==shell.querySelector('.bp-notice'))child.inert=true;}
  void mountAvatarImages(shell,avatarClient,own?photo:null,own?actor:null);
  if(focus)shell.querySelector(focus)?.focus({preventScroll:true});
 }
 async function act(task,success,focus){
  if(!current()||busy)return false;
  busy=true;shell.setAttribute('aria-busy','true');note('');
  const controls=[...shell.querySelectorAll('button,input,select')].filter(x=>!x.disabled);controls.forEach(x=>x.disabled=true);
  try{await task();if(current()){menu='';nested='';note(success);render(focus);return true;}return false;}
  catch(e){if(current())note(e?.message||'Could not complete the request.',true);return false;}
  finally{busy=false;shell.removeAttribute('aria-busy');controls.forEach(x=>{if(x.isConnected)x.disabled=false;});}
 }
 async function load(){
  if(!current())return;
  const readPresence=async()=>{try{const r=await api.presence();if(current())presence=verifiedCreatorPresence(r,profile.id,workspace);}catch{/* No authorized presence; omit it. */}};
  if(own){
   await Promise.all([readPresence(),api.details.read().then(r=>{if(current()){details=verifyDetails(r);detailError='';}}).catch(()=>{detailError='Personal details could not be loaded from the signed service.';}),
    api.read(year).then(r=>{if(current()){availability=verify(r);availabilityError='';}}).catch(()=>{availabilityError='Availability could not be loaded from the signed service.';})]);
  }else await readPresence();
  if(current()){loaded=true;render('[data-bp-action="close"]');}
 }
 function savePrefs(values){
  if(!availability){note('Availability is not loaded.',true);return;}
  const focus=tab==='working'?'[data-bp-action="tab"][data-value="working"]':
   Object.hasOwn(values,'status')&&activeStatusOf(values.status)?'[data-bp-action="status-badge"]':'[data-bp-action="avatar"]';
  void act(async()=>{availability=verify(await api.preferences(availability.revision,{status:availability.status,theme:availability.theme,week:availability.week,...values},year));},'Preferences saved.',focus);
 }
 function saveStatus(values,focus){
  if(!availability)return;
  if(!statusScheduleSupported(availability)||typeof api.status!=='function'){if(Object.hasOwn(values,'status'))savePrefs({status:values.status});return;}
  const next={status:availability.status,statusStart:availability.statusStart,statusEnd:availability.statusEnd,hideOnline:availability.hideOnline,...values};
  if(next.status==='in_office'){next.statusStart=null;next.statusEnd=null;}
  const destination=focus||(tab==='working'?`[data-bp-action="status"][data-value="${next.status}"]`:effectiveStatus(next.status,next.statusStart,next.statusEnd)!=='in_office'?'[data-bp-action="status-badge"]':'[data-bp-action="avatar"]');
  void act(async()=>{availability=verify(await api.status(availability.revision,next,year));calendar=null;},'Preferences saved.',destination);
 }
 function redrawMenu(focus=true,trigger='avatar'){
  const wrap=shell.querySelector('.bp-avatar-wrap');if(!wrap)return;
  let root=wrap.querySelector('.bp-menu');
  wrap.querySelector('.bp-avatar-button')?.setAttribute('aria-expanded',String(menu==='avatar'));
  wrap.querySelector('[data-bp-action="status-badge"]')?.setAttribute('aria-expanded',String(menu==='status'));
  if(root&&root.dataset.bpMenu!==menu){root.remove();root=null;}
  if((menu==='avatar'||menu==='status')&&!root)wrap.insertAdjacentHTML('beforeend',menus());
  else if(root&&menu==='avatar'){
   root.querySelector('.bp-submenu')?.remove();
   for(const row of root.querySelectorAll('[data-bp-submenu]')){
    const active=row.dataset.bpSubmenu===nested;
    row.querySelector('button').setAttribute('aria-expanded',String(active));
    if(active)row.insertAdjacentHTML('beforeend',submenuMarkup());
   }
  }
  if(focus)wrap.querySelector(`[data-bp-action="${trigger}"]`)?.focus({preventScroll:true});
 }
 on('pointerover',e=>{
  if(!own||!current()||busy)return;
  if(calendar&&e.target.closest('.bp-day'))paintRange(e.target.closest('.bp-day').dataset.value);
  if(menu!=='avatar'||!availability)return;
  const action=e.target.closest('[data-bp-action]')?.dataset.bpAction;
  const next=action==='theme-menu'?'themes':action==='status-menu'?'statuses':null;
  if(next&&nested!==next){nested=next;redrawMenu(false);}
 });
 // The only draft lives in the input until the signed save succeeds. No
 // optimistic update: on failure keep the editor and its value for retry.
 const actionDescriptor=el=>{const b=el?.closest?.('[data-bp-action]');return b?{action:b.dataset.bpAction,value:b.dataset.value,id:b.dataset.id}:null;};
 const findAction=d=>d&&[...shell.querySelectorAll('[data-bp-action]')].find(b=>b.dataset.bpAction===d.action&&b.dataset.value===d.value&&b.dataset.id===d.id);
 async function commitEdit(after,focus){
  if(!editing||busy||!current())return;
  const key=editing,input=shell.querySelector('#bp-edit-'+key);
  if(!input||!input.checkValidity()){note('Enter a complete, valid value.',true);input?.focus({preventScroll:true});return;}
  let value=input.value.trim().normalize('NFC');
  if(key==='name'&&!/[\u0000-\u001f\u007f<>]/u.test(value))value=value.replace(/\s+/g,' ');
  if(value===fieldValue(key)){editing='';note('');render(focus);after?.();return;}
  if(/[\u0000-\u001f\u007f<>]/u.test(value)||key==='name'&&(value.length<2||value.length>80)||key==='headline'&&value.length>80){note('Enter a valid value.',true);input.focus({preventScroll:true});return;}
  const values=key==='name'||key==='headline'?null:detailChange(details,key,value);
  if(!values&&key!=='name'&&key!=='headline'){note('Enter a valid value.',true);input.focus({preventScroll:true});return;}
  const ok=await act(async()=>{
   if(key==='name'){
    const saved=await api.rename(value);if(saved!==value)throw Error('The signed display name could not be verified.');
    displayName=saved;
   }else if(key==='headline'){
    const r=await api.headline(presence.headlineRevision,value||null);
    if(r?.contract!=='apsyntra-own-board-profile-headline-v1'||r.actorId!==actor||r.workspaceId!==workspace||r.headline!==(value||null)||!Number.isSafeInteger(r.headlineRevision)||r.headlineRevision<presence.headlineRevision)throw Error('The signed profile headline could not be verified.');
    presence={...presence,headline:r.headline,headlineRevision:r.headlineRevision};
   }else details=verifyDetails(await api.details.save(details.revision,values));
   editing='';
  },'',focus);
  if(ok)after?.();else if(current()&&editing===key)shell.querySelector('#bp-edit-'+key)?.focus({preventScroll:true});
 }
 on('pointerdown',e=>{pointerOutside=!!editing&&!e.target.closest('[data-bp-form="detail"]');});
 on('pointercancel',()=>{pointerOutside=false;});
 on('focusout',e=>{
  if(!editing||busy||pointerOutside||!e.relatedTarget||!e.target.closest('[data-bp-form="detail"]')||e.relatedTarget.closest('[data-bp-form="detail"]'))return;
  const target=actionDescriptor(e.relatedTarget);
  void commitEdit(()=>findAction(target)?.focus({preventScroll:true}));
 });
 on('click',e=>{
  pointerOutside=false;
  if(!current()){close();return;}if(busy)return;
  if(editing){
   if(e.target.closest('[data-bp-form="detail"]'))return;
   const target=actionDescriptor(e.target),backdrop=e.target===host;
   e.preventDefault();e.stopPropagation();
   void commitEdit(()=>{if(backdrop)close();else findAction(target)?.click();});
   return;
  }
  if(e.target===host){close();return;}
  if(calendar&&!e.target.closest('.bp-date-range')){calendar=null;shell.querySelector('.bp-range-calendar')?.remove();shell.querySelector('.bp-range-trigger')?.setAttribute('aria-expanded','false');}
  const b=e.target.closest('[data-bp-action]');if(!b||!host.contains(b)){if((menu==='avatar'||menu==='status')&&!e.target.closest('.bp-menu')){const trigger=menu==='status'?'status-badge':'avatar';menu=nested='';redrawMenu(true,trigger);}return;}
  const a=b.dataset.bpAction,v=b.dataset.value;if(a==='close'){close();return;}
  if(!own)return;
  if(editingWeek&&a!=='cancel-week'&&a!=='tab'){note('Save or cancel your working hours first.',true);return;}
  if(a==='edit-detail'){
   if(!Object.hasOwn(personalFields,v)||!canEdit(v))return;
   editing=v;menu=nested='';note('');render('#bp-edit-'+v);
  }
  else if(a==='tab'){editingWeek=false;tab=v;menu=nested='';note('');render(`[data-bp-action="tab"][data-value="${v}"]`);}
  else if(a==='avatar'){menu=menu==='avatar'?'':'avatar';nested='';redrawMenu();}
  else if(a==='status-badge'&&availability&&activeStatusOf(availability.status)){
   menu=menu==='status'?'':'status';nested='';redrawMenu(true,'status-badge');
   if(menu==='status'&&e.detail===0)shell.querySelector('.bp-status-direct [aria-pressed="true"]')?.focus({preventScroll:true});
  }
  else if(a==='theme-menu'||a==='status-menu'){if(!availability){note('Availability is not loaded.',true);return;}nested=a==='theme-menu'?'themes':'statuses';redrawMenu(false);shell.querySelector('.bp-submenu button')?.focus();}
  else if(a==='theme'&&Object.hasOwn(tones,v))savePrefs({theme:v});
  else if(a==='status'&&statuses.some(s=>s[0]===v)){calendar=null;saveStatus(v===availability.status?{status:v}:{status:v,statusStart:null,statusEnd:null});}
  else if(a==='range-toggle'&&availability&&statusScheduleSupported(availability)&&availability.status!=='in_office'){
   if(calendar)calendar=null;else{const date=availability.statusStart||manilaToday();calendar={y:Number(date.slice(0,4)),m:Number(date.slice(5,7))-1,anchor:null,hover:null};}
   render(calendar?'.bp-day[aria-current="date"],.bp-range-calendar select':'[data-bp-action="range-toggle"]');
  }
  else if(a==='range-cancel'){calendar=null;render('[data-bp-action="range-toggle"]');}
  else if(a==='range-clear'){saveStatus({statusStart:null,statusEnd:null},'[data-bp-action="range-toggle"]');}
  else if(a==='range-month'&&calendar){const d=new Date(Date.UTC(calendar.y,calendar.m+Number(v),1));calendar.y=d.getUTCFullYear();calendar.m=d.getUTCMonth();render(`[data-bp-action="range-month"][data-value="${v}"]`);}
  else if(a==='range-day'&&calendar&&validDate(v)){
   if(!calendar.anchor){calendar.anchor=v;calendar.hover=v;render(`.bp-day[data-value="${v}"]`);}
   else{const [start,end]=orderedRange(calendar.anchor,v);if(!statusRangeValid(start,end)){note('Choose a date range of up to 366 days.',true);return;}saveStatus({statusStart:start,statusEnd:end},'[data-bp-action="range-toggle"]');}
  }
  else if(a==='photo'){menu='photo';nested='';render('[data-bp-action="choose-photo"]');}
  else if(a==='choose-photo')shell.querySelector('.bp-photo-file')?.click();
  else if(a==='remove-photo'&&photo&&confirm('Remove your profile picture?'))void act(async()=>{avatarBusy(true);try{const r=await avatarClient.remove(actor,photo);if(current()){photo=r.path;avatarSaved(r);}}finally{avatarBusy(false);}},'Profile picture removed.','[data-bp-action="avatar"]');
  else if(a==='cancel-popup'){menu=nested='';render(tab==='schedule'?'[data-bp-action="pto"]':'[data-bp-action="avatar"]');}
  else if(a==='teams')exploreTeams();
  else if(a==='account'||a==='notifications'||a==='password')accountSettings(a==='account'?'profile':a);
  else if(a==='retry')void act(load,'','[data-bp-action="close"]');
  else if(a==='edit-week'){editingWeek=true;render('[name=day0]');}
  else if(a==='cancel-week'){editingWeek=false;render('[data-bp-action=edit-week]');}
  else if(a==='year'){const next=year+Number(v);if(next>=1900&&next<=9999)void act(async()=>{const r=verify(await api.read(next),next);availability=r;year=next;},'','[data-bp-action="year"]');}
  else if(a==='pto'){menu='pto';requestId=crypto.randomUUID();render('.bp-popup input[name="start"]');}
  else if(a==='remove-pto'&&availability?.pto.some(p=>p.id===b.dataset.id)&&confirm('Remove this personal time off entry?'))void act(async()=>{availability=verify(await api.remove(b.dataset.id,year));},'Time off removed.','[data-bp-action="pto"]');
 });
 on('change',e=>{
  if(!own||!current()||busy)return;const el=e.target;
  if(el.matches('[data-bp-hide-online]')){const checked=el.checked;el.checked=availability.hideOnline;saveStatus({hideOnline:checked},'[data-bp-hide-online]');return;}
  if(calendar&&el.matches('[data-bp-calendar]')){
   const value=Number(el.value);if(el.dataset.bpCalendar==='month'&&Number.isInteger(value)&&value>=0&&value<12)calendar.m=value;
   else if(el.dataset.bpCalendar==='year'&&Number.isInteger(value)&&value>=1900&&value<=9999)calendar.y=value;
   render('#'+el.id);return;
  }
  if(el.matches('.bp-photo-file')&&el.files?.length){
   const file=el.files[0];el.value='';
   void act(async()=>{const blob=await prepareAvatarImage(file);if(!current())throw Error('Profile account changed.');avatarBusy(true);try{const r=await avatarClient.save(blob,actor,photo);if(current()){photo=r.path;avatarSaved(r);}}finally{avatarBusy(false);}},'Profile picture saved.','[data-bp-action="avatar"]');return;
  }
  if(el.matches('[name^="day"]')){const i=el.name.slice(3),form=el.form;for(const key of ['start','end']){const input=form.elements[key+i];input.disabled=!el.checked;input.required=el.checked;}}
  if(el.name==='start'&&el.form?.dataset.bpForm==='pto'){const end=el.form.elements.end;if(!end.value||end.value<el.value)end.value=el.value;end.min=el.value||'1900-01-01';}
 });
 on('submit',e=>{
  const f=e.target;if(!f.matches('[data-bp-form]'))return;e.preventDefault();if(!current()||!own||busy)return;
  const form=new FormData(f);
  if(f.dataset.bpForm==='detail'&&f.dataset.key===editing){void commitEdit(null,'#bp-edit-'+editing);}
  else if(f.dataset.bpForm==='week'&&availability){const week=days.map((_,i)=>form.has('day'+i)?{start:form.get('start'+i),end:form.get('end'+i)}:null);if(!validWeek(week)){note('Each working day needs a start time before the end time.',true);return;}void act(async()=>{availability=verify(await api.preferences(availability.revision,{status:availability.status,theme:availability.theme,week},year));editingWeek=false;},'Working hours saved.','[data-bp-action=edit-week]');}
  else if(f.dataset.bpForm==='pto'&&availability){const start=form.get('start'),end=form.get('end'),name=String(form.get('name')||'').trim();if(!validPtoRange(start,end)||!name||name.length>80){note('Enter a name (up to 80 characters) and valid start/end dates, up to 366 days.',true);return;}const selectedYear=Number(start.slice(0,4));void act(async()=>{const r=verify(await api.add(requestId,start,end,name,selectedYear),selectedYear);availability=r;year=selectedYear;},'Personal time off saved.','[data-bp-action="pto"]');}

 });
 on('focusin',e=>{if(calendar&&e.target.matches('.bp-day'))paintRange(e.target.dataset.value);});
 on('keydown',e=>{
  if(!busy&&e.target.matches('.bp-working [role=radio]')&&['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();const i=statuses.findIndex(s=>s[0]===e.target.dataset.value);const v=statuses[(i+(e.key==='ArrowRight'||e.key==='ArrowDown'?1:7))%8][0];saveStatus({status:v,statusStart:null,statusEnd:null});return;}
  if(e.key==='Enter'&&editing&&e.target.closest('[data-bp-form="detail"]')&&e.target.type!=='date'){e.preventDefault();void commitEdit(null,'#bp-edit-'+editing);return;}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(busy)return;if(calendar){calendar=null;render('[data-bp-action="range-toggle"]');}else if(editing){const key=editing;editing='';note('');render('#bp-edit-'+key);}else if(editingWeek){editingWeek=false;note('');render('[data-bp-action=edit-week]');}else if(nested){nested='';redrawMenu();}else if(menu==='avatar'||menu==='status'){const trigger=menu==='status'?'status-badge':'avatar';menu=nested='';redrawMenu(true,trigger);}else if(menu){menu='';render(tab==='schedule'?'[data-bp-action="pto"]':'[data-bp-action="avatar"]');}else close();}
  if(e.key==='Tab'){const scope=shell.querySelector('.bp-popup')||shell;const controls=[...scope.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(x=>x.getClientRects().length&&!x.closest('[inert]'));if(controls.length&&e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1).focus();}else if(controls.length&&!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0].focus();}}
 });
 // Do not expose an unstyled dialog, run layout-dependent code, or start a
 // signed profile read until the scoped CSS has actually loaded.
 void ensureProfileStyles().then(()=>{
  if(!current())return;
  render('[data-bp-action="close"]');void load();
 },()=>{
  if(!current())return;
  // A failed CSS request must leave a usable close control and allow retry
  // on the next open rather than strand the user in an empty overlay.
  Object.assign(host.style,{position:'fixed',inset:'0',zIndex:'12000',display:'grid',placeItems:'center',padding:'16px',background:'rgba(13,23,43,.52)'});
  Object.assign(shell.style,{width:'min(420px,100%)',padding:'24px',borderRadius:'12px',background:'var(--panel,#fff)',color:'var(--text,#263242)'});
  shell.innerHTML='<h2 id="bp-title">Profile unavailable</h2><p role="alert">Profile styles could not be loaded. Close and reopen the profile to try again.</p>'+button('Close','close');
  shell.querySelector('[data-bp-action="close"]')?.focus();
 });
 return ()=>{disposed=true;events.abort();};
}
