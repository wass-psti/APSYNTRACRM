import {lucideMarkup} from '../../lucide-icons.js?v=cp-board-profile-notifications-19';
import {avatarImageMarkup,mountAvatarImages,prepareAvatarImage} from '../../profile-avatar.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=16)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${lucideMarkup(name)}</svg>`;
const mutedBoardsIllustration=()=>`<svg class="bp-n-empty-art" xmlns="http://www.w3.org/2000/svg" width="120" height="88" viewBox="0 0 120 88" aria-hidden="true" focusable="false">
 <rect x="12" y="17" width="104" height="68" rx="4" fill="#cbdafa"/>
 <path d="M16 21h8v62h-8z" fill="#dbe5fb"/>
 <path d="M28 45h79v33H28z" fill="#e9efff"/>
 <path d="M28 56h79M28 67h79M78 45v33" stroke="#cad9fa" stroke-width="1.5"/>
 <path d="M33 50h24M33 61h31M33 72h24" stroke="#d6e2fb" stroke-width="2" stroke-linecap="round"/>
 <path d="M27 45v33" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>
 <path d="M52 32q6.5 8 13 0m11 0q6.5 8 13 0" stroke="#172749" stroke-width="1.9" fill="none" stroke-linecap="round"/>
 <path d="M22 5c7.3 0 13 5.8 13 13v7.5c0 3.2 1.2 5.1 3.3 7.6 1 1.1.2 3-1.4 3H7.1c-1.5 0-2.4-1.9-1.4-3C7.9 30.6 9 28.7 9 25.5V18C9 10.8 14.7 5 22 5z" fill="#6960f5"/>
 <circle cx="22" cy="4" r="3" fill="#6960f5"/>
 <path d="M16.5 35.5a5.5 5.5 0 0 0 11 0" fill="#6960f5"/>
 <path d="M5 41 39 7" stroke="#292d3e" stroke-width="1.9" stroke-linecap="round"/>
</svg>`;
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
export const regionDefaults=Object.freeze({language:'en',timezone:'Asia/Manila',hourCycle:'12',dateOrder:'mdy',firstDay:'monday'});
const languages=[['en','English'],['de','Deutsch'],['es','Español'],['fr','Français'],['it','Italiano'],['nl','Nederlands'],['pl','Polski'],['pt','Português'],['ru','Русский'],['ja','日本語'],['ko','한국어'],['zh-CN','简体中文'],['zh-TW','繁體中文'],['tr','Türkçe'],['sv','Svenska'],['id','Bahasa Indonesia']];
const validZone=z=>{try{return typeof z==='string'&&z.length<=100&&!!new Intl.DateTimeFormat('en',{timeZone:z}).format();}catch{return false;}};
export const validRegion=(r,actor,workspace)=>r?.contract==='apsyntra-own-profile-region-v1'&&r.actorId===actor&&r.workspaceId===workspace&&Number.isSafeInteger(r.revision)&&r.revision>=0&&languages.some(l=>l[0]===r.language)&&validZone(r.timezone)&&['12','24'].includes(r.hourCycle)&&['mdy','dmy'].includes(r.dateOrder)&&['sunday','monday'].includes(r.firstDay);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const validSessions=(r,actor,workspace)=>r?.contract==='apsyntra-own-profile-sessions-v1'&&r.actorId===actor&&r.workspaceId===workspace&&uuid(r.currentSessionId)&&Number.isSafeInteger(r.total)&&r.total>=1&&Array.isArray(r.sessions)&&r.sessions.length===Math.min(r.total,100)&&new Set(r.sessions.map(s=>s.id)).size===r.sessions.length&&r.sessions.filter(s=>s.current).length===1&&r.sessions.every(s=>uuid(s.id)&&s.current===(s.id===r.currentSessionId)&&(s.userAgent===null||typeof s.userAgent==='string'&&s.userAgent.length<=512)&&(s.ip===null||typeof s.ip==='string'&&s.ip.length<=64)&&(s.lastUsage===null||typeof s.lastUsage==='string'&&Number.isFinite(Date.parse(s.lastUsage))));
export function sessionDevice(ua=''){
 const u=String(ua||'');const mobile=/Android|iPhone|iPad|Mobile/i.test(u);
 const os=/iPad/i.test(u)?'iPad':/iPhone/i.test(u)?'iPhone':/Android/i.test(u)?'Android':/Windows/i.test(u)?'Windows':/Macintosh|Mac OS/i.test(u)?'Mac':/Linux/i.test(u)?'Linux':mobile?'Mobile':'Unknown device';
 const browser=/Edg(?:A|iOS)?[\/ ]/i.test(u)?'Edge':/OPR[\/ ]|Opera/i.test(u)?'Opera':/Firefox|FxiOS/i.test(u)?'Firefox':/Chrome|CriOS|Chromium/i.test(u)?'Chrome':/Safari/i.test(u)?'Safari':'';
 return {label:browser?os+' · '+browser:os,mobile};
}
export function regionDate(value,p=regionDefaults,timeZone='UTC'){
 const d=new Date(value);if(!Number.isFinite(d.valueOf()))return 'Unavailable';
 const parts=new Intl.DateTimeFormat(p.language,{timeZone,year:'numeric',month:'short',day:'2-digit'}).formatToParts(d);
 const get=k=>parts.find(v=>v.type===k)?.value||'';
 return p.dateOrder==='dmy'?get('day')+' '+get('month')+' '+get('year'):get('month')+' '+get('day')+', '+get('year');
}
const regionTime=(value,p=regionDefaults,timeZone=p.timezone,hourCycle=p.hourCycle)=>new Intl.DateTimeFormat(p.language,{timeZone,hour:'numeric',minute:'2-digit',hourCycle:hourCycle==='12'?'h12':'h23'}).format(new Date(value));
const relativeUsage=(value,p)=>{if(!value)return 'Unavailable';const secs=Math.max(0,(Date.now()-Date.parse(value))/1000),fmt=new Intl.RelativeTimeFormat(p.language,{numeric:'auto'});for(const [unit,div] of [['year',31536000],['month',2592000],['day',86400],['hour',3600],['minute',60]])if(secs>=div)return fmt.format(-Math.floor(secs/div),unit);return fmt.format(0,'second');};
function timezoneOptions(selected){
 const zones=new Set(['UTC','Asia/Manila','Asia/Shanghai',...(Intl.supportedValuesOf?.('timeZone')||['America/New_York','America/Los_Angeles','Europe/London','Europe/Paris','Asia/Tokyo','Asia/Singapore','Australia/Sydney']),selected]);
 return [...zones].filter(validZone).map(zone=>{const offset=new Intl.DateTimeFormat('en-US',{timeZone:zone,timeZoneName:'longOffset'}).formatToParts(Date.now()).find(p=>p.type==='timeZoneName')?.value||'GMT';const match=offset.match(/GMT([+-])(\d{2}):(\d{2})/);const sort=match?(match[1]==='-'?-1:1)*(Number(match[2])*60+Number(match[3])):0;return {value:zone,label:'('+offset+') '+zone.replace(/_/g,' ').replace(/\//g,' / '),sort};}).sort((a,b)=>a.sort-b.sort||a.label.localeCompare(b.label));
}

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
 link.href=new URL('./board-personal-profile.css?v=27',import.meta.url).href;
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

export function mountBoardPersonalProfile(host,{profile,actor,workspace,authorized,api,avatarClient,avatarSaved,avatarBusy=()=>{},exploreTeams,close,initialChannel=null}){
 const own=profile.self===true&&profile.id===actor;
 let details=null,availability=null,presence=null,year=new Date().getFullYear(),tab=own&&['teams','slack'].includes(initialChannel)?'notifications':'personal',busy=false,disposed=false,menu='',nested='',requestId=null;
 let editing='',editingWeek=false, photo=profile.avatarPath||null,detailError='',availabilityError='',notice='',error=false;
 let displayName=profile.name,loaded=false,pointerOutside=false,calendar=null;
 let recoveryMessage='',region=null,regionError='',regionSaved='',sessions=null,sessionsError='',sessionRead=0,combo='',comboIndex=-1,zoneOptions=null;
 let teamChoices=[],channelChoices=[],selectedTeam='';
 let notifications=null,notificationError='',notificationRead=0,notificationBusy=false,notificationMenu='',channelSetup=tab==='notifications'?initialChannel:'',mutedOpen=false,mutedRows=[],mutedMore=false,renderedTab='',desktopDismissed=false;
 const dismissKey='apsyntra:board-desktop-prompt:'+actor+':'+workspace;
 try{desktopDismissed=localStorage.getItem(dismissKey)==='1';}catch{}
 const formatting=()=>region||regionDefaults;
 const displayDate=d=>regionDate(d+'T00:00:00Z',formatting());
 const displayWeekTime=t=>regionTime('2000-01-01T'+t+':00Z',formatting(),'UTC');
 const checkRegion=r=>{if(!validRegion(r,actor,workspace))throw Error('The signed regional settings could not be verified.');return r;};
 const checkSessions=r=>{if(!validSessions(r,actor,workspace))throw Error('The signed session history could not be verified.');return r;};
 const passwordValid=f=>{const a=f.elements.current.value,b=f.elements.newPassword.value,c=f.elements.confirmation.value;return !!a&&a.length<=72&&b.length>=12&&b.length<=72&&a!==b&&b===c&&/[A-Za-z]/.test(b)&&/[0-9]/.test(b);};

 const initial=()=>displayName.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
 const current=()=>!disposed&&host.isConnected&&authorized();
 const shell=document.createElement('section');shell.className='bp-dialog';shell.setAttribute('role','dialog');shell.setAttribute('aria-modal','true');shell.setAttribute('aria-labelledby','bp-title');
 host.append(shell);
 const events=new AbortController(),on=(name,fn)=>host.addEventListener(name,fn,{signal:events.signal});
 // Notification help uses one viewport-clamped tooltip instead of pseudo-elements
 // clipped by the scrolling settings pane. Other profile tooltips are unchanged.
 let notificationTip=null,tipAnchor=null,tipOldDescription=null;
 function hideNotificationTip(){
  if(tipAnchor){if(tipOldDescription===null)tipAnchor.removeAttribute('aria-describedby');else tipAnchor.setAttribute('aria-describedby',tipOldDescription);}
  notificationTip?.remove();notificationTip=tipAnchor=tipOldDescription=null;
 }
 function showNotificationTip(anchor){
  if(!current()||!anchor?.closest('.bp-notifications,.bp-sessions')||!anchor.dataset.bpTip)return;
  if(tipAnchor===anchor)return;
  hideNotificationTip();tipAnchor=anchor;tipOldDescription=anchor.getAttribute('aria-describedby');
  const tip=document.createElement('div');tip.className='bp-n-floating-tip';tip.id='bp-n-floating-tip';tip.setAttribute('role','tooltip');tip.textContent=anchor.dataset.bpTip;
  shell.append(tip);notificationTip=tip;
  anchor.setAttribute('aria-describedby',[tipOldDescription,tip.id].filter(Boolean).join(' '));
  const r=anchor.getBoundingClientRect(),bounds=shell.getBoundingClientRect(),margin=10;
  const leftBound=Math.max(margin,bounds.left+margin),rightBound=Math.min(innerWidth-margin,bounds.right-margin);
  tip.style.maxWidth=Math.max(100,Math.min(240,rightBound-leftBound))+'px';
  const w=tip.offsetWidth,h=tip.offsetHeight;
  const left=Math.max(leftBound,Math.min((r.left+r.right-w)/2,rightBound-w));
  const topBound=Math.max(margin,bounds.top+margin),bottomBound=Math.min(innerHeight-margin,bounds.bottom-margin);
  const above=r.top-h-9,below=r.bottom+9;
  let x=left,y=above>=topBound?above:Math.max(topBound,Math.min(below,bottomBound-h)),side=above>=topBound?'above':'below';
  if(anchor.closest('.bp-n-label,.bp-n-prompt,.bp-n-desktop')&&r.right+10+w<=rightBound){x=r.right+10;y=Math.max(topBound,Math.min(r.top+(r.height-h)/2,bottomBound-h));side='right';}
  tip.dataset.side=side;tip.style.left=x+'px';tip.style.top=y+'px';
  tip.style.setProperty('--bp-n-tip-arrow',Math.max(10,Math.min(w-10,(r.left+r.right)/2-x))+'px');
  tip.style.setProperty('--bp-n-tip-arrow-y',Math.max(10,Math.min(h-10,(r.top+r.bottom)/2-y))+'px');
 }
 on('pointerover',e=>{const anchor=e.target.closest?.('.bp-notifications [data-bp-tip],.bp-sessions [data-bp-tip]');if(anchor&&!anchor.contains(e.relatedTarget))showNotificationTip(anchor);});
 on('pointermove',e=>{if(tipAnchor)return;const anchor=e.target.closest?.('.bp-notifications [data-bp-tip],.bp-sessions [data-bp-tip]');if(anchor)showNotificationTip(anchor);});
 on('pointerout',e=>{if(tipAnchor&&tipAnchor.contains(e.target)&&!tipAnchor.contains(e.relatedTarget))hideNotificationTip();});
 on('focusin',e=>{const anchor=e.target.closest?.('.bp-notifications [data-bp-tip],.bp-sessions [data-bp-tip]');if(anchor?.matches(':focus-visible'))showNotificationTip(anchor);});
 on('focusout',e=>{if(tipAnchor&&tipAnchor.contains(e.target)&&!tipAnchor.contains(e.relatedTarget))hideNotificationTip();});
 host.addEventListener('scroll',hideNotificationTip,{capture:true,signal:events.signal});
 window.addEventListener('resize',hideNotificationTip,{signal:events.signal});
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
  const shown=value?(key==='birthday'?new Intl.DateTimeFormat(formatting().language,{month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):key==='anniversary'?displayDate(value):value):f.placeholder;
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
  ${editingWeek?`<form data-bp-form="week"><div class="bp-week">${days.map((d,i)=>`<fieldset><legend>${d}</legend><label><input type="checkbox" name="day${i}" ${availability.week[i]?'checked':''}> Working day</label><label>From<input type="time" name="start${i}" value="${availability.week[i]?.start||''}" ${availability.week[i]?'':'disabled'}></label><label>To<input type="time" name="end${i}" value="${availability.week[i]?.end||''}" ${availability.week[i]?'':'disabled'}></label></fieldset>`).join('')}</div><button class="bp-secondary" type="submit">Save working hours</button>${button('Cancel','cancel-week')}</form>`:`<div class="bp-week-summary">${days.map((d,i)=>`<div><strong>${d}</strong><span>${availability.week[i]?esc(displayWeekTime(availability.week[i].start)+' – '+displayWeekTime(availability.week[i].end)):'Not set'}</span></div>`).join('')}</div>${button(icon('pencil',14)+' Edit working hours','edit-week','class="bp-secondary"')}`}
  <div class="bp-section-head bp-year"><h4>${icon('calendar',18)} Time off · ${year}</h4><div>${button(icon('chevron-left'),'year','data-value="-1" aria-label="Previous year" data-bp-tip="Previous year" '+(year===1900?'disabled':''))}${button(icon('chevron-right'),'year','data-value="1" aria-label="Next year" data-bp-tip="Next year" '+(year===9999?'disabled':''))}</div></div>
  <div class="bp-table-scroll"><table><thead><tr><th>Name</th><th>Dates</th><th>Days</th><th>Type</th><th><span class="bp-sr">Actions</span></th></tr></thead><tbody>${availability.pto.length?availability.pto.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(displayDate(p.start))} – ${esc(displayDate(p.end))}</td><td>${p.days}</td><td>Personal time off</td><td>${button('Remove','remove-pto',`data-id="${esc(p.id)}" class="bp-secondary" aria-label="Remove ${esc(p.name)}"`)}</td></tr>`).join(''):'<tr><td colspan="5">There is no time off for this year.</td></tr>'}</tbody></table></div><small>Days are inclusive calendar days.</small>`;
 }

 function calendarMarkup(){
  if(!calendar)return '';
  const {y,m,anchor,hover}=calendar,first=new Date(Date.UTC(y,m,1)),startDay=formatting().firstDay==='monday'?1:0,offset=(first.getUTCDay()-startDay+7)%7;
  const months=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat(formatting().language,{month:'short',timeZone:'UTC'}).format(new Date(Date.UTC(y,i,1))));
  const [lo,hi]=anchor?orderedRange(anchor,hover||anchor):[availability.statusStart,availability.statusEnd];
  const dates=Array.from({length:42},(_,i)=>new Date(Date.UTC(y,m,1-offset+i)));
  return `<section class="bp-range-calendar" aria-label="Choose status date range"><div class="bp-calendar-head"><label class="bp-sr" for="bp-range-month">Month</label><select id="bp-range-month" data-bp-calendar="month">${months.map((name,i)=>`<option value="${i}" ${i===m?'selected':''}>${esc(name)}</option>`).join('')}</select><label class="bp-sr" for="bp-range-year">Year</label><input id="bp-range-year" data-bp-calendar="year" type="number" min="1900" max="9999" value="${y}" aria-label="Year">${button(icon('chevron-left'),'range-month','data-value="-1" aria-label="Previous month" '+(y===1900&&m===0?'disabled':''))}${button(icon('chevron-right'),'range-month','data-value="1" aria-label="Next month" '+(y===9999&&m===11?'disabled':''))}</div>
  <div class="bp-calendar-days">${Array.from({length:7},(_,i)=>new Intl.DateTimeFormat(formatting().language,{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2027,0,3+((i+startDay)%7))))).map(d=>`<span class="bp-calendar-weekday">${d}</span>`).join('')}${dates.map(d=>{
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
   <label class="bp-status-checkbox bp-unavailable"><input type="checkbox" disabled> Disable email and mobile notifications while not in the office</label><small class="bp-status-help">This working status does not pause Boards notifications. Manage email preferences separately in Notifications.</small>
   <div class="bp-activity-settings"><h4>User activity indication</h4><label class="bp-status-checkbox"><input type="checkbox" data-bp-hide-online ${availability.hideOnline?'checked':''} ${supported?'':'disabled'}> Hide my Boards activity (also hides other users’ activity from me)</label><small class="bp-status-help">Applies to recent Boards activity, not working status or attendance.</small></div></div></section>`;
 }
 // Region and session reads are separately signed, never inferred from creator data.
 const optionsFor=key=>key==='language'?languages.map(([value,label])=>({value,label,search:new Intl.DisplayNames(['en'],{type:'language'}).of(value)})):(zoneOptions??=timezoneOptions(formatting().timezone));
 const comboField=(key,label)=>{const selected=optionsFor(key).find(o=>o.value===region[key]);return `<div class="bp-region-field"><label for="bp-region-${key}">${label}</label><div class="bp-combo"><div class="bp-combo-control"><input id="bp-region-${key}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="bp-region-list-${key}" data-bp-combo="${key}" type="text" autocomplete="off" value="${esc(selected?.label||region[key])}"><button type="button" data-bp-action="combo-toggle" data-value="${key}" aria-label="Show ${label.toLowerCase()} options">${icon('chevron-down')}</button></div><div hidden class="bp-combo-list" role="listbox" id="bp-region-list-${key}" aria-label="${label}"></div></div></div>`;};
 const radioGroup=(key,label,choices)=>`<fieldset class="bp-region-field bp-region-radio"><legend>${label}${regionSaved===key?'<span class="bp-saved" role="status">Change saved</span>':''}</legend>${choices.map(([value,label])=>`<label><input type="radio" name="bp-region-${key}" data-bp-region="${key}" value="${value}" ${region[key]===value?'checked':''}><span>${esc(label)}</span></label>`).join('')}</fieldset>`;
 function regionPanel(){
  if(!region)return `<h3>Language &amp; region</h3><p class="bp-muted">${esc(regionError||'Loading regional preferences…')}</p>${regionError?button('Retry','region-retry','class="bp-secondary"'):''}`;
  const now=Date.now();return `<section class="bp-preferences-panel"><h3>Language &amp; region</h3><p class="bp-muted">Choose how dates and times are displayed in your Boards profile. Other CRM workflows retain their configured language and business timezone.</p><div class="bp-region-controls">${comboField('language','Language')}${comboField('timezone','Timezone')}${radioGroup('hourCycle','Time format',[['12','12 hours · '+regionTime(now,region,region.timezone,'12')],['24','24 hours · '+regionTime(now,region,region.timezone,'24')]])}${radioGroup('dateOrder','Date format',[['mdy',regionDate(now,{...region,dateOrder:'mdy'},region.timezone)],['dmy',regionDate(now,{...region,dateOrder:'dmy'},region.timezone)]])}${radioGroup('firstDay','First day displayed on your calendars',[['sunday','Sunday'],['monday','Monday']])}</div></section>`;
 }
 function passwordPanel(){
  return `<section class="bp-preferences-panel"><h3>Password</h3><p class="bp-muted">Update your account password securely, or request a recovery email.</p><form class="bp-password-form" data-bp-form="password"><label class="bp-field"><span>Current password</span><input name="current" type="password" required maxlength="72" autocomplete="current-password"></label><div class="bp-password-recovery"><span>Forgot your password?</span>${button('Reset password via email','password-recovery','class="bp-link"')}</div><label class="bp-field"><span>New password</span><input name="newPassword" type="password" required minlength="12" maxlength="72" autocomplete="new-password" aria-describedby="bp-password-rules"></label><small id="bp-password-rules">12–72 characters, including a letter and a number.</small><label class="bp-field"><span>Confirm new password</span><input name="confirmation" type="password" required maxlength="72" autocomplete="new-password"></label><div class="bp-password-validation" role="status"></div><button type="submit" class="bp-primary" disabled>Save password</button></form></section>`;
 }
 function sessionPanel(){
  if(!sessions)return `<section class="bp-sessions"><h3>Session history</h3><p class="bp-muted" role="status">${esc(sessionsError||'Loading your sessions…')}</p>${sessionsError?button('Retry','sessions-refresh','class="bp-secondary"'):''}</section>`;
  const p=formatting(),locationHelp='The authentication service does not record the geographic location of sessions.';
  const usageHelp='Last recorded authentication activity, not necessarily the last time you used the CRM.';
  const cellTip=(value,tip=value,extra='')=>`<span class="bp-session-value" tabindex="0" data-bp-tip="${esc(tip)}" ${extra}>${esc(value)}</span>`;
  const headerTip=(label,tip)=>`<span class="bp-session-column-label">${label}<span class="bp-session-info" tabindex="0" data-bp-tip="${esc(tip)}" aria-label="${esc(tip)}">${icon('info',13)}</span></span>`;
  return `<section class="bp-sessions"><h3>Session history</h3>
   <div class="bp-session-heading"><span class="bp-session-count" role="status">${sessions.total} ${sessions.total===1?'Session':'Sessions'}${sessions.total>sessions.sessions.length?' · Latest '+sessions.sessions.length:''}</span>${button(icon('refresh-cw',14)+' Refresh','sessions-refresh','class="bp-session-refresh" aria-label="Refresh sessions" data-bp-tip="Reload your signed sessions"')}</div>
   <div class="bp-session-scroll" tabindex="0" role="region" aria-label="Your signed sessions"><table aria-label="Session history"><colgroup><col class="bp-session-device-col"><col class="bp-session-location-col"><col class="bp-session-ip-col"><col class="bp-session-date-col"><col class="bp-session-time-col"><col class="bp-session-action-col"></colgroup><thead><tr><th scope="col">Device</th><th scope="col">${headerTip('Location',locationHelp)}</th><th scope="col">IP</th><th scope="col">${headerTip('Last usage',usageHelp)}</th><th scope="col">Time</th><th scope="col"><span class="bp-sr">Actions</span></th></tr></thead><tbody>${sessions.sessions.map(row=>{
    const device=sessionDevice(row.userAgent),ip=row.ip||'Unavailable';
    const tip=row.current?'Sign out this browser and return to the login screen.':'End this '+device.label+' refresh session. You will need to sign in again on that device. Issued access tokens may remain valid until expiry.';
    return `<tr><td><span class="bp-device" tabindex="0" data-bp-tip="${esc(device.label)}">${icon(device.mobile?'smartphone':'monitor',20)}<span class="bp-device-label">${esc(device.label)}</span></span>${row.current?'<span class="bp-current-device">This device</span>':''}</td><td>${cellTip('Unavailable',locationHelp,'aria-description="'+esc(locationHelp)+'"')}</td><td>${cellTip(ip)}</td><td>${row.lastUsage?esc(regionDate(row.lastUsage,p,p.timezone)):'Unavailable'}</td><td>${esc(relativeUsage(row.lastUsage,p))}</td><td>${button('Log out','session-revoke',`class="bp-secondary bp-session-logout" data-value="${row.id}" data-bp-tip="${esc(tip)}" aria-label="Log out ${esc(device.label)}${row.current?' (this device)':''}" aria-description="${esc(tip)}"`)}</td></tr>`;
   }).join('')}</tbody></table></div></section>`;
 }

 async function readRegion(){
  try{if(!api.region?.read)throw Error();const r=checkRegion(await api.region.read());if(current()){region=r;regionError='';zoneOptions=null;}}
  catch{if(current())regionError='Regional preferences could not be loaded from the signed service.';}
 }
 async function readSessions(){
  const seq=++sessionRead;sessions=null;sessionsError='';render();
  try{const r=checkSessions(await api.sessions.read());if(current()&&seq===sessionRead)sessions=r;}
  catch{if(current()&&seq===sessionRead)sessionsError='Session history could not be loaded from the signed service.';}
  if(current()&&seq===sessionRead&&tab==='sessions')render('[data-bp-action="tab"][data-value="sessions"]');
 }
 function closeCombo(){
  if(!combo)return;const key=combo,input=shell.querySelector('[data-bp-combo="'+key+'"]'),list=shell.querySelector('#bp-region-list-'+key);
  if(input){input.value=optionsFor(key).find(o=>o.value===region[key])?.label||region[key];input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
  if(list)list.hidden=true;combo='';comboIndex=-1;
 }
 function filterCombo(key,query=''){
  const input=shell.querySelector('[data-bp-combo="'+key+'"]'),list=shell.querySelector('#bp-region-list-'+key);if(!input||!list)return;
  const filtered=optionsFor(key).filter(o=>(o.label+' '+o.value+' '+(o.search||'')).toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  list.innerHTML=filtered.length?filtered.map((o,i)=>`<button type="button" role="option" tabindex="-1" id="bp-option-${key}-${i}" data-bp-action="combo-select" data-value="${esc(o.value)}" aria-selected="${region[key]===o.value}">${esc(o.label)}</button>`).join(''):'<p>No results</p>';
  list.hidden=false;input.setAttribute('aria-expanded','true');comboIndex=-1;input.removeAttribute('aria-activedescendant');
 }
 function openCombo(key){
  if(combo===key)return;closeCombo();combo=key;const input=shell.querySelector('[data-bp-combo="'+key+'"]');input.focus();input.select();filterCombo(key);
 }
 function saveRegion(key,value){
  if(!region||!Object.hasOwn(regionDefaults,key)||region[key]===value){closeCombo();return;}
  closeCombo();const next={...region,...{[key]:value}};if(!validRegion(next,actor,workspace))return;
  regionSaved='';
  void act(async()=>{region=checkRegion(await api.region.save(region.revision,next));regionSaved=key;},'Change saved.',key==='language'||key==='timezone'?'#bp-region-'+key:'[data-bp-region="'+key+'"][value="'+value+'"]').then(ok=>{if(!ok&&current())render();});
 }
 // Dedicated Boards delivery controls. Unsupported product events are not pretend switches.
 const notificationGroups=[
  ['Communication',[
   ['mention','Mentioned me','in an update or reply','at-sign','editable'],
   ['owned','Wrote an update','on an item I own','message-circle','editable','You become the item owner when creating an item. APSYNTRA uses the item creator as its owner for these alerts.'],
   ['campaign','Campaigns','notifications from campaigns',null,'unavailable'],
   ['subscribed','Wrote an update','on an item I’m subscribed to','message-circle','editable','You’re automatically subscribed to eligible items you create or are assigned to, or subscribed manually. Explicit item preferences take precedence.'],
   ['thread_reply','Replied','to a thread I commented on or reacted to','reply','editable'],
   ['own_reply','Replied','to an update I wrote','reply','editable'],
   ['reactions','Reactions','to my update','thumbs-up','editable']]],
  ['Collaboration',[
   ['assigned','Assigned me','to an item','circle-user-round','editable','Applies to the primary item assignee, not other People columns.'],
   ['invitations','Invitations','to workspace, board, doc, item, or team','user-plus','unavailable'],
   ['template','Template changes','by the template owner','sparkles','unavailable'],
   ['notetaker','Notetaker','When Notetaker is waiting to join a meeting','audio-lines','unavailable']]],
  ['Requests',[
   ['access','Requests access','to boards & dashboards','lock','unavailable'],
   ['installation','Requests installation','to install & purchase apps','puzzle','unavailable']]],
  ['Automations',[
   ['automation','Automations with a "notify" step','this does not include "send an email" automations','bot','unavailable'],
   ['failure','Automation failures','when automations don’t run as expected','triangle-alert','unavailable'],
   ['api','Platform API','custom notifications using the API','network','unavailable','Custom notifications can be created by developers through supported integrations. APSYNTRA does not yet expose a general-purpose Boards notification API.']]],
  ['Sign-ups',[
   ['signup','Signed up','after I have invited them','user-check','unavailable'],
   ['nosignup','Didn’t sign up','after I have invited them','user-minus','unavailable']]],
  ['Security',[
   ['violation','Violation summaries','for breaching DLP policies','triangle-alert','unavailable'],
   ['file_deleted','File has been deleted','for breaching data policies','triangle-alert','unavailable'],
   ['redacted','Update has been deleted or redacted','for breaching data policies','message-circle','unavailable']]],
  ['Reminders',[
   ['reminder','Scheduled update reminders','Reminders you explicitly set on an update','calendar','required','Scheduled reminders are delivered because you requested them. Cancel the reminder in the update to stop it.']]]
 ];
 const activityKeys=['thread_reply','own_reply','reactions','owned','subscribed','assigned'];
 const legacyActivityKeys=activityKeys.slice(0,3);
 const extendedActivity=r=>activityKeys.slice(3).every(k=>typeof r?.activity?.[k]==='boolean');
 const desktopTip='Make sure to enable notifications in both your browser and device settings. Keep APSYNTRA open to receive desktop alerts.';
 const unavailableTip='This event is not currently supported in the APSYNTRA Boards inbox.';
 const emailKeys=['mention','owned','subscribed','thread_reply','own_reply','assigned','reminder'];
 const emailUnsupported='This notification is not available on Email';
 const infoTip=t=>'<span class="bp-n-info" tabindex="0" data-bp-tip="'+esc(t)+'" aria-label="'+esc(t)+'">'+icon('info',15)+'</span>';
 const boardIdValid=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
 function verifyMentionPrefs(r){
  if(r?.contract!=='apsyntra-own-board-mention-preferences-v1'||r.actorId!==actor||r.workspaceId!==workspace||r.boardId!==null||typeof r.mentionsEnabled!=='boolean'||!Number.isSafeInteger(r.revision)||r.revision<0||typeof r.hasMore!=='boolean'||!Array.isArray(r.mutedBoards)||r.mutedBoards.length>50||!r.mutedBoards.every(b=>boardIdValid(b.id)&&typeof b.name==='string')||new Set(r.mutedBoards.map(b=>b.id)).size!==r.mutedBoards.length||(Object.hasOwn(r,'mutedTotal')&&(!Number.isSafeInteger(r.mutedTotal)||r.mutedTotal<r.mutedBoards.length||(r.hasMore&&r.mutedTotal<=r.mutedBoards.length))))throw Error('The signed mention preferences could not be verified.');
  return r;
 }
 function verifyDesktop(r){
  if(r?.contract!=='apsyntra-own-board-desktop-preferences-v1'||r.actorId!==actor||r.workspaceId!==workspace||typeof r.enabled!=='boolean'||!r.activity||!legacyActivityKeys.every(k=>typeof r.activity[k]==='boolean')||(!extendedActivity(r)&&activityKeys.slice(3).some(k=>Object.hasOwn(r.activity,k)))||!Number.isSafeInteger(r.revision)||r.revision<0)throw Error('The signed desktop preference could not be verified.');
  return r;
 }
 function verifyEmail(r){
  if(r?.contract!=='apsyntra-own-board-email-preferences-v1'||r.actorId!==actor||r.workspaceId!==workspace||!Number.isSafeInteger(r.revision)||r.revision<0||typeof r.deliveryReady!=='boolean'||!r.events||Object.keys(r.events).length!==emailKeys.length||!emailKeys.every(k=>typeof r.events[k]==='boolean'))throw Error('The signed email preferences could not be verified.');
  return r;
 }
 function verifyChannels(r){
  if(r?.contract!=='apsyntra-own-board-channels-v1'||r.actorId!==actor||r.workspaceId!==workspace||typeof r.deliveryReady!=='boolean'||!r.providers||
   !['teams','slack'].every(p=>{const c=r.providers[p];return c&&['disconnected','authorized','pending','connected','error'].includes(c.status)&&typeof c.oauthReady==='boolean'&&['webhook','slack_oauth','teams_graph'].includes(c.transport)&&(c.destination===null||typeof c.destination==='string')&&Number.isSafeInteger(c.revision)&&c.revision>=0&&c.events&&Object.keys(c.events).length===emailKeys.length&&emailKeys.every(k=>typeof c.events[k]==='boolean');}))throw Error('Signed channel preferences could not be verified.');
  return r;
 }
 async function channelAction(provider,action,webhook=null,events=null){
  if(!current()||!own||!notifications?.channels||notificationBusy||busy||!['teams','slack'].includes(provider))return;
  const focus='[data-bp-action="notification-connect"][data-value="'+provider+'"]';
  const revision=notifications.channels.providers[provider].revision;
  notificationBusy=true;note(action==='refresh'?'Checking connection…':'Saving connection…');render(focus);
  try{
   const result=verifyChannels(await (action==='refresh'?api.notifications.channels.read():api.notifications.channels.save(provider,revision,action,webhook,events)));
   if(current()&&notifications){notifications.channels=result;note(action==='connect'?'Test message queued. Check your destination and refresh the connection status.':action==='disconnect'?'Connection disconnected.':action==='preferences'?'Channel preferences saved.':'Connection status refreshed.');}
  }catch{if(current())note('The connection request could not be completed. Check your authorization and current status, then refresh before retrying.',true);}
  finally{notificationBusy=false;if(current()&&tab==='notifications')render(focus);}
 }
 async function channelConnect(provider){
  if(!current()||!own||notificationBusy||busy)return;
  channelSetup=provider;notificationMenu='';
  const c=notifications?.channels?.providers[provider],focus='[data-bp-action="notification-connect"][data-value="'+provider+'"]';
  if(!c?.oauthReady||!notifications.channels.deliveryReady){render(focus);return;}
  notificationBusy=true;note('Opening secure provider authorization…');render(focus);
  try{
   const r=await api.notifications.channels.begin(provider,c.revision);
   const u=new URL(r.authorizeUrl);
   const expected=provider==='teams'?'https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize':'https://slack.com/oauth/v2/authorize';
   if(r.contract!=='apsyntra-board-channel-oauth-begin-v1'||r.provider!==provider||u.origin+u.pathname!==expected||u.username||u.password||u.hash||!/^[a-f0-9]{64}$/.test(u.searchParams.get('state')||'')||!current())throw Error('Invalid authorization URL');
   api.notifications.channels.navigate(u.href);
  }catch{if(current())note('Could not open provider authorization. Refresh the connection and try again.',true);}
  finally{notificationBusy=false;if(current()&&tab==='notifications')render(focus);}
 }
 async function channelTarget(action,teamId=null,channelId=null){
  if(!current()||!own||notificationBusy||busy||notifications?.channels?.providers.teams.status!=='authorized')return;
  notificationBusy=true;note(action==='select'?'Saving destination…':'Loading Microsoft Teams…');render();
  try{
   const result=await api.notifications.channels.target(notifications.channels.providers.teams.revision,action,teamId,channelId);
   if(result?.contract!=='apsyntra-board-channel-target-v1'||result.selected!==(action==='select')||!Array.isArray(result.items)||result.items.length>1000||!result.items.every(x=>typeof x.id==='string'&&x.id.length<=300&&typeof x.label==='string'))throw Error('Invalid destination response');
   if(!current())return;
   notifications.channels=verifyChannels(await api.notifications.channels.read());
   if(action==='select'){teamChoices=[];channelChoices=[];selectedTeam='';note('Test message queued. Refresh the connection status after it arrives.');}
   else if(teamId){selectedTeam=teamId;channelChoices=result.items;note(channelChoices.length?'Select a channel.':'No eligible standard channels found.');}
   else{teamChoices=result.items;selectedTeam='';channelChoices=[];note(teamChoices.length?'Choose a team.':'No joined teams found.');}
  }catch{if(current())note('The Teams destination could not be loaded or saved. Refresh or reconnect and try again.',true);}
  finally{notificationBusy=false;if(current()&&tab==='notifications')render();}
 }
 const browserPermission=()=>typeof globalThis.Notification==='function'&&globalThis.isSecureContext?Notification.permission:'unsupported';
 async function readNotifications(){
  const epoch=++notificationRead;
  notificationError='';notifications=null;render();
  try{
   const [mention,desktop,email,channels]=await Promise.all([api.notifications.mentions.read(null,null),api.notifications.desktop.read(),api.notifications.email?Promise.resolve().then(()=>api.notifications.email.read()).then(verifyEmail).catch(()=>null):null,api.notifications.channels?Promise.resolve().then(()=>api.notifications.channels.read()).then(verifyChannels).catch(()=>null):null]);
   if(!current()||epoch!==notificationRead)return;
   const checkedMention=verifyMentionPrefs(mention);
   if(Object.hasOwn(checkedMention,'mutedTotal')&&checkedMention.hasMore!==(checkedMention.mutedTotal>checkedMention.mutedBoards.length))throw Error('The signed muted board count could not be verified.');
   notifications={mention:checkedMention,desktop:verifyDesktop(desktop),email,channels};
   mutedRows=notifications.mention.mutedBoards;mutedMore=notifications.mention.hasMore;
  }catch(e){if(current()&&epoch===notificationRead){notifications=null;notificationError=e?.message||'Notification preferences could not be loaded.';}}
  if(current()&&tab==='notifications'&&epoch===notificationRead)render();
 }
 async function mutateNotifications(task,focus){
  if(!current()||!own||!notifications||notificationBusy||busy)return;
  notificationBusy=true;notificationMenu='';note('Saving notification preferences…');render(focus);
  try{await task();if(current()){note('Notification preferences saved.');api.notifications.afterSave();}}
  catch(e){if(current())note(e?.message||'Notification preferences could not be saved.',true);}
  finally{notificationBusy=false;if(current()&&tab==='notifications')render(focus);}
 }
 function setMention(enabled,focus){
  if(!notifications||notifications.mention.mentionsEnabled===enabled){notificationMenu='';render(focus);return;}
  void mutateNotifications(async()=>{
   const r=verifyMentionPrefs(await api.notifications.mentions.save(notifications.mention.revision,enabled,null));
   if(current()){notifications.mention=r;mutedRows=r.mutedBoards;mutedMore=r.hasMore;}
  },focus);
 }
 function setActivity(key,enabled){
  if(!notifications||!activityKeys.includes(key)||(!extendedActivity(notifications.desktop)&&!legacyActivityKeys.includes(key)))return;
  const focus='[data-bp-notification="'+key+'"]';
  void mutateNotifications(async()=>{
   const r=verifyDesktop(await api.notifications.activity.save(notifications.desktop.revision,{...notifications.desktop.activity,[key]:enabled}));
   if(current())notifications.desktop=r;
  },focus);
 }
 function setAllNotifications(enabled){
  void mutateNotifications(async()=>{
   const r=await api.notifications.bulk(notifications.mention.revision,notifications.desktop.revision,enabled,extendedActivity(notifications.desktop));
   const mention=verifyMentionPrefs(r?.mention),desktop=verifyDesktop(r?.desktop);
   if(current()){notifications={...notifications,mention,desktop};mutedRows=mention.mutedBoards;mutedMore=mention.hasMore;}
  },'[data-bp-action="notification-menu"]');
 }
 function setEmail(key,enabled){
  if(!notifications?.email||!emailKeys.includes(key))return;
  void mutateNotifications(async()=>{
   const r=verifyEmail(await api.notifications.email.save(notifications.email.revision,{...notifications.email.events,[key]:enabled}));
   if(current())notifications.email=r;
  },'[data-bp-email="'+key+'"]');
 }
 function setAllEmail(enabled){
  if(!notifications?.email)return;
  void mutateNotifications(async()=>{
   const r=verifyEmail(await api.notifications.email.save(notifications.email.revision,Object.fromEntries(emailKeys.map(k=>[k,enabled]))));
   if(current())notifications.email=r;
  },'[data-bp-action="notification-email-menu"]');
 }
 async function toggleDesktop(enable,focus){
  if(notificationBusy||!notifications)return;
  // requestPermission must run directly in the user's click handler.
  if(enable){
   const permission=browserPermission();
   if(permission==='unsupported'){note('Desktop notifications are unavailable in this browser or context.',true);return;}
   let granted=permission;
   if(permission==='default'){
    notificationBusy=true;notificationMenu='';channelSetup='';
    try{const pending=Notification.requestPermission();render(focus);granted=await pending;}catch{granted='denied';}
    finally{notificationBusy=false;}
   }
   if(!current()||tab!=='notifications')return;
   if(granted!=='granted'){note('Desktop notifications were not allowed. Enable them in your browser and device settings.',true);render(focus);return;}
  }
  void mutateNotifications(async()=>{
   const r=verifyDesktop(await api.notifications.desktop.save(notifications.desktop.revision,enable));
   if(current())notifications.desktop=r;
  },focus);
 }
 async function unmuteBoard(id){
  if(!mutedRows.some(b=>b.id===id))return;
  void mutateNotifications(async()=>{
   const r=await api.notifications.mentions.save(notifications.mention.revision,true,id);
   if(!current())return;
   if(r?.contract!=='apsyntra-own-board-mention-preferences-v1'||r.actorId!==actor||r.workspaceId!==workspace||r.boardId!==id||r.boardMuted!==false||!Number.isSafeInteger(r.revision))throw Error('The unmute result could not be verified.');
   const list=verifyMentionPrefs(await api.notifications.mentions.read(null,null));
   if(current()){notifications.mention=list;mutedRows=list.mutedBoards;mutedMore=list.hasMore;}
  },'[data-bp-action="notification-muted"]');
 }
 async function moreMuted(){
  if(notificationBusy||!mutedMore||!mutedRows.length)return;
  notificationBusy=true;render();
  try{const r=verifyMentionPrefs(await api.notifications.mentions.read(null,mutedRows.at(-1).id));if(!current())return;
   if(r.revision!==notifications.mention.revision||(Object.hasOwn(r,'mutedTotal')&&(r.mutedTotal!==notifications.mention.mutedTotal||mutedRows.length+r.mutedBoards.length>r.mutedTotal||r.hasMore!==(mutedRows.length+r.mutedBoards.length<r.mutedTotal))))throw Error('Mute preferences changed; refresh to continue.');
   if(r.mutedBoards.some(b=>mutedRows.some(m=>m.id===b.id)))throw Error('Invalid muted board page.');
   mutedRows=[...mutedRows,...r.mutedBoards];mutedMore=r.hasMore;
  }catch(e){if(current())note(e?.message||'Could not load more muted boards.',true);}
  finally{notificationBusy=false;if(current()&&tab==='notifications')render('[data-bp-action="notification-more"]');}
 }
 function notificationPanel(){
  const header='<div class="bp-n-heading"><div><h3>Notifications '+infoTip('We may still send you important notifications about your account and content outside of your preferred notification settings')+'</h3><p class="bp-n-subtitle">Manage your notification preferences</p></div></div>';
  if(notificationError)return '<section class="bp-notifications">'+header+'<div role="alert" class="bp-card">'+esc(notificationError)+' '+button('Retry','notification-retry','class="bp-secondary"')+'</div></section>';
  if(!notifications)return '<section class="bp-notifications">'+header+'<p role="status">Loading signed notification preferences…</p></section>';
  const {mention,desktop,email,channels}=notifications,permission=browserPermission(),blocked=permission==='denied'||permission==='unsupported';
  const disabled=notificationBusy?'disabled':'';
  const tooltip=(tip)=>'data-bp-tip="'+esc(tip)+'" aria-label="'+esc(tip)+'" tabindex="0"';
  const emailTip=email?'Email settings are saved separately from In-app. '+(email.deliveryReady?'New eligible events are queued for delivery.':'Delivery is paused until the email service is available; no alerts are backfilled.'):'Email preferences could not be loaded. Refresh to retry.';
  const check=(key,label,status,channel)=>{
   const isEmail=channel==='email',awaiting=activityKeys.slice(3).includes(key)&&!extendedActivity(desktop);
   const active=isEmail?Boolean(email&&emailKeys.includes(key)):status==='editable'&&!awaiting;
   const required=!isEmail&&status==='required';
   const tip=isEmail?(emailKeys.includes(key)?emailTip:emailUnsupported):awaiting?'This event requires the new Boards notification backend.':required?'This notification can’t be turned off once scheduled. Cancel it from the original update.':unavailableTip;
   const checked=active&&(isEmail?email.events[key]:key==='mention'?mention.mentionsEnabled:desktop.activity[key]);
   return '<div class="bp-n-cell" role="cell">'+(active?'<input type="checkbox" '+(isEmail?'data-bp-email':'data-bp-notification')+'="'+key+'" aria-label="'+esc(label+' — '+(isEmail?'Email':'In-app'))+'" '+(checked?'checked ':'')+disabled+'>':'<span class="bp-n-disabled" '+tooltip(tip)+'><input type="checkbox" disabled '+(required?'checked ':'')+' aria-label="'+esc(label+' — '+channel)+'"></span>')+'</div>';
  };
  const channelMenu=(kind,label,glyph,action,bulkAction)=>button(icon(glyph,16)+' <span>'+label+'</span><span class="bp-n-chevron">'+icon('chevron-down',14)+'</span>',action,'class="bp-n-channel-button" aria-label="'+label+' notification preferences" aria-expanded="'+(notificationMenu===kind)+'" '+(notificationMenu===kind?'aria-controls="bp-n-'+kind+'-menu" ':'')+(kind==='email'&&notificationMenu!==kind&&!email?.deliveryReady?'data-bp-tip="'+esc(emailTip)+'" ':'')+disabled)+(notificationMenu===kind?'<div class="bp-n-menu" id="bp-n-'+kind+'-menu">'+button('Select all',bulkAction,'data-value="all"')+button('Select none',bulkAction,'data-value="none"')+'</div>':'');
  const inAppHeader=channelMenu('inapp','In APSYNTRA','bell','notification-menu','notification-bulk');
  const emailHeader=email?channelMenu('email','Email','mail','notification-email-menu','notification-email-bulk'):'<span class="bp-n-disabled" '+tooltip(emailTip)+'>'+icon('mail',16)+' Email '+icon('lock',13)+'</span>';
  const desktopStatus=desktop.enabled?(permission==='granted'?'Enabled on this browser':'Enabled for your account · browser access '+(blocked?'blocked or unavailable':'not yet granted')):'Off for your account';
  const desktopButton=button('<span class="bp-n-switch-label '+(!desktop.enabled?'bp-n-switch-current':'')+'">Disable</span><span class="bp-n-switch-track" aria-hidden="true"><span></span></span><span class="bp-n-switch-label '+(desktop.enabled?'bp-n-switch-current':'')+'">Enable</span>','notification-desktop','data-value="'+(desktop.enabled?'off':'on')+'" class="bp-n-switch" role="switch" aria-checked="'+desktop.enabled+'" aria-label="Desktop notifications" aria-describedby="bp-desktop-description" '+disabled);
  const prompt=!desktopDismissed&&permission!=='granted'&&!desktop.enabled?'<div class="bp-n-prompt"><div><strong>'+icon('monitor',16)+' Desktop notifications</strong><p>Receive notifications directly on this computer '+infoTip(desktopTip)+'</p></div><div class="bp-n-actions">'+button('Dismiss','notification-dismiss',disabled)+button('Enable desktop notifications','notification-desktop','class="bp-primary" data-value="on" '+disabled)+'</div></div>':'';
  const providerNames={teams:'Microsoft Teams',slack:'Slack'};
  const providerButton=(provider,glyph)=>{
   const c=channels?.providers[provider],status=c?.status||'unavailable';
   const label=(['connected','authorized','pending','error'].includes(status)?'Manage ':'Connect ')+providerNames[provider];
   const hint=status==='disconnected'&&c&&!c.oauthReady?'Administrator setup required':{disconnected:'Not connected',authorized:'Choose a channel',pending:'Test pending',connected:'Connected',error:'Connection needs attention',unavailable:'Service unavailable'}[status];
   const tooltipLabel=status==='disconnected'?(provider==='teams'?'Connect MS Teams':'Connect Slack'):label+' — '+hint;
   return button(icon(status==='connected'?'check':'plus',14)+'<span class="bp-n-provider-brand" data-provider="'+provider+'">'+icon(glyph,18)+'</span>','notification-connect','data-value="'+provider+'" class="bp-n-connect" aria-label="'+label+'" aria-expanded="'+(channelSetup===provider)+'" data-bp-tip="'+esc(tooltipLabel+(status==='disconnected'&&c&&!c.oauthReady?' — '+hint:''))+'" '+disabled);
  };
  const providerPanel=(()=>{
   if(!channelSetup)return '';
   const name=providerNames[channelSetup],c=channels?.providers[channelSetup],status=c?.status||'unavailable';
   const title=name+({connected:' is connected',authorized:' authorization completed',pending:' test is pending',disconnected:' is not connected',error:' needs attention',unavailable:' settings are unavailable'}[status]);
   const eventOptions=c?notificationGroups.flatMap(([,rows])=>rows).filter(([key])=>emailKeys.includes(key)).map(([key,label])=>'<label><input type="checkbox" name="'+key+'" '+(c.events[key]?'checked ':'')+disabled+'> '+esc(label)+'</label>').join(''):'';
   const reconnect=(status==='disconnected'||status==='error'||status==='authorized')&&c?.oauthReady&&channels.deliveryReady?button(status==='disconnected'?'Continue to '+name:'Reconnect '+name,'notification-start-oauth','class="bp-primary" '+disabled):'';
   const opts=rows=>rows.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.label)+'</option>').join('');
   const targets=status==='authorized'&&channelSetup==='teams'?'<div class="bp-n-provider-form"><p>Choose a standard channel you are authorized to post to. Messages are sent as your Microsoft account.</p>'+
    button('Load teams','notification-teams-load','class="bp-secondary" '+disabled)+
    (teamChoices.length?'<form data-bp-form="channel-team"><label>Team <select name="teamId" required '+disabled+'><option value="">Select team</option>'+teamChoices.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===selectedTeam?'selected':'')+'>'+esc(x.label)+'</option>').join('')+'</select></label> <button type="submit" '+disabled+'>Load channels</button></form>':'')+
    (selectedTeam&&channelChoices.length?'<form data-bp-form="channel-target"><label>Channel <select name="channelId" required '+disabled+'><option value="">Select channel</option>'+opts(channelChoices)+'</select></label> <button type="submit" class="bp-primary" '+disabled+'>Connect and send test</button></form>':'')+'</div>':'';
   const form=status==='connected'?'<form class="bp-n-provider-form" data-bp-form="channel" data-provider="'+channelSetup+'">'+
    (c.destination?'<p>Destination: <strong>'+esc(c.destination)+'</strong></p>':'')+
    '<fieldset class="bp-n-provider-events"><legend>Send these events to '+name+'</legend>'+eventOptions+'</fieldset><p>Only generic event alerts and a link to APSYNTRA are sent. Board content is not included. Personal board mutes apply except to explicit reminders.</p>'+
    '<div class="bp-n-provider-actions"><button type="submit" class="bp-primary" '+disabled+'>Save preferences</button></div></form>':'';
   return '<div class="bp-n-connection-detail" id="bp-n-connection-detail" role="region" aria-label="'+name+' connection"><div class="bp-n-provider-content"><header>'+icon(status==='connected'?'check-circle':'info',19)+'<div><strong>'+title+'</strong><p>'+({connected:'The provider accepted the test request. Choose which Boards events to receive.',authorized:'Your Microsoft account is authorized. Select where notifications should be sent.',pending:'A test request is queued. Refresh in about a minute; no activity alerts are sent until the test is accepted.',disconnected:'Authorize your account on '+name+' to receive selected Boards events.',error:'The previous test or delivery could not be verified. Reconnect or disconnect.',unavailable:'The signed connection service could not be loaded. Reload notification preferences to retry.'}[status])+'</p></div></header>'+
    (c&&!c.oauthReady&&status!=='connected'?'<p role="status">The '+name+' OAuth application is not configured. Your CRM administrator must register the application before account authorization is available.</p>':'')+
    (channels&&!channels.deliveryReady?'<p role="status">The channel delivery worker is temporarily unavailable. New alerts are not backfilled.</p>':'')+targets+form+
    (c?'<div class="bp-n-provider-actions">'+reconnect+button('Refresh status','notification-channel-refresh','class="bp-secondary" '+disabled)+(status!=='disconnected'?button('Disconnect','notification-channel-disconnect','class="bp-secondary" '+disabled):'')+'</div>':'')+
    '</div>'+button(icon('x',16),'notification-connect-close','aria-label="Close connection information" class="bp-n-detail-close" '+disabled)+'</div>';
  })();
  const mutedCount=Object.hasOwn(mention,'mutedTotal')?mention.mutedTotal:mutedRows.length+(mutedMore?'+':'');
  const mutedHeader='<span class="bp-n-muted-copy"><span class="bp-n-muted-title"><span class="bp-n-muted-board-icon" aria-hidden="true">'+icon('panel-left',18)+'<span>'+icon('bell-off',11)+'</span></span><strong>Muted Boards / <span class="bp-n-count">'+mutedCount+'</span></strong></span><span class="bp-n-muted-description">These are boards you muted for yourself</span><span class="bp-n-muted-secondary">Boards you muted for members and boards muted by their owners won&#39;t appear here</span></span>'+icon(mutedOpen?'chevron-up':'chevron-down',18);
  const emptyMuted='<div class="bp-n-empty">'+mutedBoardsIllustration()+'<h4 class="bp-n-empty-title">No muted boards yet</h4><p><span>You can mute any board from the board&#39;s menu.</span><span>Once you mute a board, it will show up here.</span></p></div>';
  return '<section class="bp-notifications">'+header+prompt+
   '<div class="bp-n-card bp-n-matrix"><div class="bp-n-grid" role="table" aria-label="System notification preferences" aria-colcount="4"><div class="bp-n-row bp-n-columns bp-n-matrix-header" role="row"><div role="columnheader" class="bp-n-system-heading"><h4>System Notifications</h4>'+button(icon('refresh-cw',14),'notification-retry','class="bp-n-refresh" aria-label="Refresh notification preferences" data-bp-tip="Reload saved preferences" '+disabled)+'</div><div role="columnheader" class="bp-n-channel">'+inAppHeader+'</div><div role="columnheader" class="bp-n-channel">'+emailHeader+'</div><div role="columnheader" class="bp-n-integrations" aria-label="Messaging integrations">'+providerButton('teams','users')+providerButton('slack','hash')+'</div></div>'+
   (providerPanel?'<div class="bp-n-connection-row" role="row"><div role="cell" aria-colspan="4">'+providerPanel+'</div></div>':'')+
   notificationGroups.map(([group,rows])=>'<div class="bp-n-group" role="rowgroup"><div class="bp-n-group-title" role="row"><div role="columnheader" aria-colspan="4">'+esc(group)+'</div></div>'+rows.map(([key,label,desc,glyph,status,tip])=>'<div class="bp-n-row '+(status==='unavailable'?'bp-n-unavailable':'')+'" role="row" data-bp-event="'+key+'"><div class="bp-n-label" role="rowheader">'+(glyph?'<span class="bp-n-event-icon">'+icon(glyph,18)+'</span>':'')+'<div><strong>'+esc(label)+'</strong><small>'+esc(desc)+(tip?' '+infoTip(tip):'')+'</small></div></div>'+check(key,label,status,'inapp')+check(key,label,status,'email')+'<div class="bp-n-row-spacer" role="cell"></div></div>').join('')+'</div>').join('')+'</div></div>'+
   '<div class="bp-n-card bp-n-desktop"><div class="bp-n-label"><div><h4>'+icon('monitor',16)+' Desktop notifications</h4><p id="bp-desktop-description">Receive notifications directly on this computer '+infoTip(desktopTip)+'</p><span class="bp-n-desktop-state" role="status">'+esc(desktopStatus)+'</span></div></div><div class="bp-n-actions">'+(desktop.enabled&&permission!=='granted'?button('Allow this browser','notification-desktop','data-value="on" class="bp-secondary" '+disabled):'')+desktopButton+'</div></div>'+
   '<div class="bp-n-card bp-n-muted">'+button(mutedHeader,'notification-muted','class="bp-n-muted-trigger" aria-expanded="'+mutedOpen+'" aria-controls="bp-n-muted-list" '+disabled)+'<div class="bp-n-muted-list" id="bp-n-muted-list" '+(mutedOpen?'':'hidden')+'>'+(mutedOpen?(mutedRows.length?mutedRows.map(b=>'<div class="bp-n-muted-row"><span>'+icon('layout-grid')+' '+esc(b.name)+'</span>'+button('Unmute','notification-unmute','data-value="'+b.id+'" class="bp-secondary" aria-label="Unmute '+esc(b.name)+'" '+disabled)+'</div>').join(''):emptyMuted)+(mutedMore?button('Load more','notification-more','class="bp-secondary bp-n-more" '+disabled):''):'')+'</div></div>'+
   (email&&!email.deliveryReady?'<div class="bp-n-email-status" role="status">'+icon('mail',16)+' Email preferences can be saved. Delivery is paused while the mail service is unavailable.</div>':'')+
   '</section>';
 }
 function popup(){
  if(menu==='photo')return `<div class="bp-popup"><section class="bp-photo-popup" role="dialog" aria-modal="true" aria-labelledby="bp-photo-title">${button(icon('x',18),'cancel-popup','class="bp-photo-close" aria-label="Close" data-bp-tip="Close"')}<div class="bp-photo-content"><header><h3 id="bp-photo-title">Change profile picture</h3></header><p>Help your team members identify you easily.</p><div class="bp-photo-preview">${avatarMarkup()}</div><input class="bp-photo-file" hidden name="image" type="file" accept="image/jpeg,image/png,image/webp">${button(icon('upload')+' Upload image','choose-photo','class="bp-primary"')}</div></section></div>`;
  if(menu==='pto')return `<div class="bp-popup"><section role="dialog" aria-modal="true" aria-labelledby="bp-pto-title"><header><h3 id="bp-pto-title">Add PTO</h3>${button(icon('x',20),'cancel-popup','aria-label="Close" data-bp-tip="Close"')}</header><p>Select dates for your personal time off.</p><form data-bp-form="pto">${textInput('Name','name','Personal time off','Name')}<label class="bp-field"><span>Start date</span><input required name="start" type="date" min="1900-01-01" max="9999-12-31" data-aps-input-native></label><label class="bp-field"><span>End date</span><input required name="end" type="date" min="1900-01-01" max="9999-12-31" data-aps-input-native></label><p class="bp-muted">Recorded for availability only, not a leave approval.</p><footer>${button('Cancel','cancel-popup')}<button class="bp-primary" type="submit">Add</button></footer></form></section></div>`;
  return '';
 }
 function render(focus){
  if(!current())return;hideNotificationTip();
  const tabs=[['personal','Personal info','user'],['schedule','Schedule','calendar'],['working','Working status','briefcase'],['notifications','Notifications','bell'],['region','Language &amp; region','globe'],['password','Password','lock'],['sessions','Session history','history']];
  const previousBody=shell.querySelector('.bp-body'),scroll=tab===renderedTab&&tab==='notifications'?previousBody?.scrollTop:0;
  renderedTab=tab;
  shell.classList.toggle('bp-notifications-view',tab==='notifications');
  shell.classList.toggle('bp-sessions-view',tab==='sessions');
  host.classList.toggle('bp-notification-overlay',tab==='notifications');
  shell.innerHTML=`<header class="bp-header"><h2 id="bp-title">Profile</h2>${button(icon('x',20),'close','class="bp-close" aria-label="Close" data-bp-tip="Close"')}</header>
  <div class="bp-layout ${own?'':'bp-readonly'}">${own?`<nav class="bp-tabs" aria-label="Profile sections">${tabs.map(([key,label,symbol])=>button(icon(symbol)+label,'tab',`data-value="${key}" aria-current="${tab===key?'page':'false'}"`)).join('')}
  </nav>`:''}
  <div class="bp-body">${tab==='schedule'?schedule():tab==='working'?working():tab==='notifications'?notificationPanel():tab==='region'?regionPanel():tab==='password'?passwordPanel():tab==='sessions'?sessionPanel():personal()}</div></div><div class="bp-notice ${error?'bp-error':''}" role="status" aria-live="polite">${esc(notice)}</div>${popup()}`;
  if(menu==='photo'||menu==='pto'){const pop=shell.querySelector('.bp-popup');for(const child of shell.children)if(child!==pop&&child!==shell.querySelector('.bp-notice'))child.inert=true;}
  void mountAvatarImages(shell,avatarClient,own?photo:null,own?actor:null);
  if(scroll)shell.querySelector('.bp-body').scrollTop=scroll;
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
   await Promise.all([readRegion(),readPresence(),api.details.read().then(r=>{if(current()){details=verifyDetails(r);detailError='';}}).catch(()=>{detailError='Personal details could not be loaded from the signed service.';}),
    api.read(year).then(r=>{if(current()){availability=verify(r);availabilityError='';}}).catch(()=>{availabilityError='Availability could not be loaded from the signed service.';})]);
  }else await readPresence();
  if(current()){loaded=true;if(tab!=='password'&&tab!=='notifications'&&(tab!=='sessions'||sessions))render('[data-bp-action="close"]');}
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
  hideNotificationTip();pointerOutside=false;
  if(!current()){close();return;}if(busy)return;
  if(editing){
   if(e.target.closest('[data-bp-form="detail"]'))return;
   const target=actionDescriptor(e.target),backdrop=e.target===host;
   e.preventDefault();e.stopPropagation();
   void commitEdit(()=>{if(backdrop)close();else findAction(target)?.click();});
   return;
  }
  if(e.target===host){if(!notificationBusy)close();return;}
  if(calendar&&!e.target.closest('.bp-date-range')){calendar=null;shell.querySelector('.bp-range-calendar')?.remove();shell.querySelector('.bp-range-trigger')?.setAttribute('aria-expanded','false');}
  if(combo&&!e.target.closest('.bp-combo'))closeCombo();
  if(notificationMenu&&!e.target.closest('.bp-n-channel')){notificationMenu='';shell.querySelector('.bp-n-menu')?.remove();shell.querySelectorAll('[data-bp-action=notification-menu],[data-bp-action=notification-email-menu]').forEach(b=>b.setAttribute('aria-expanded','false'));}
  if(tab==='region'&&e.target.matches('[data-bp-combo]')){openCombo(e.target.dataset.bpCombo);return;}
  const b=e.target.closest('[data-bp-action]');if(!b||!host.contains(b)){if((menu==='avatar'||menu==='status')&&!e.target.closest('.bp-menu')){const trigger=menu==='status'?'status-badge':'avatar';menu=nested='';redrawMenu(true,trigger);}return;}
  const a=b.dataset.bpAction,v=b.dataset.value;if(a==='close'){if(!notificationBusy)close();return;}
  if(!own)return;
  if(editingWeek&&a!=='cancel-week'&&a!=='tab'){note('Save or cancel your working hours first.',true);return;}
  if(a==='edit-detail'){
   if(!Object.hasOwn(personalFields,v)||!canEdit(v))return;
   editing=v;menu=nested='';note('');render('#bp-edit-'+v);
  }
  else if(a==='tab'){if(notificationBusy||!['personal','schedule','working','notifications','region','password','sessions'].includes(v))return;closeCombo();editingWeek=false;editing='';calendar=null;tab=v;menu=nested=notificationMenu=channelSetup='';note('');render(`[data-bp-action="tab"][data-value="${v}"]`);if(v==='sessions')void readSessions();if(v==='notifications')void readNotifications();}
  else if(a==='notification-retry'){channelSetup='';void readNotifications();}

  else if(a==='notification-menu'){channelSetup='';notificationMenu=notificationMenu==='inapp'?'':'inapp';render('[data-bp-action="notification-menu"]');}
  else if(a==='notification-bulk')setAllNotifications(v==='all');
  else if(a==='notification-email-menu'){channelSetup='';notificationMenu=notificationMenu==='email'?'':'email';render('[data-bp-action="notification-email-menu"]');}
  else if(a==='notification-email-bulk')setAllEmail(v==='all');
  else if(a==='notification-connect'&&['teams','slack'].includes(v)){notificationMenu='';const c=notifications?.channels?.providers[v];if(channelSetup!==v&&c?.status==='disconnected'&&c.oauthReady&&notifications.channels.deliveryReady){void channelConnect(v);return;}channelSetup=channelSetup===v?'':v;teamChoices=[];channelChoices=[];selectedTeam='';render('[data-bp-action="notification-connect"][data-value="'+v+'"]');}
  else if(a==='notification-start-oauth'&&channelSetup){void channelConnect(channelSetup);}
  else if(a==='notification-teams-load'&&channelSetup==='teams'){void channelTarget('list');}
  else if(a==='notification-channel-refresh'&&channelSetup){void channelAction(channelSetup,'refresh');}
  else if(a==='notification-channel-disconnect'&&channelSetup){void channelAction(channelSetup,'disconnect');}
  else if(a==='notification-connect-close'){const provider=channelSetup;channelSetup='';render('[data-bp-action="notification-connect"][data-value="'+provider+'"]');}
  else if(a==='notification-muted'){mutedOpen=!mutedOpen;render('[data-bp-action="notification-muted"]');}
  else if(a==='notification-unmute')void unmuteBoard(v);
  else if(a==='notification-more')void moreMuted();
  else if(a==='notification-dismiss'){desktopDismissed=true;try{localStorage.setItem(dismissKey,'1');}catch{}render('[data-bp-action="notification-menu"]');}
  else if(a==='notification-desktop')void toggleDesktop(v==='on','[data-bp-action="notification-desktop"][role="switch"]');
  else if(a==='combo-toggle'){if(combo===v)closeCombo();else openCombo(v);}
  else if(a==='combo-select'&&combo){saveRegion(combo,v);}
  else if(a==='region-retry')void act(readRegion,'','[data-bp-action="tab"][data-value="region"]');
  else if(a==='sessions-refresh')void readSessions();
  else if(a==='password-recovery'&&confirm('Send password recovery instructions to your verified account email?')){void act(async()=>{const message=await api.password.recover();if(current())recoveryMessage=message;},'','[data-bp-action="password-recovery"]').then(ok=>{if(ok&&current())note(recoveryMessage);recoveryMessage='';});}
  else if(a==='session-revoke'&&sessions){const row=sessions.sessions.find(s=>s.id===v);if(!row)return;if(!confirm(row.current?'Log out of this device?':'Log out this other device? It will need to sign in again.'))return;
   if(row.current){void act(()=>api.sessions.logoutCurrent(),'','');return;}
   void act(async()=>{sessions=checkSessions(await api.sessions.revoke(row.id));},'Session revoked.','[data-bp-action="sessions-refresh"]');
  }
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
  else if(a==='retry')void act(load,'','[data-bp-action="close"]');
  else if(a==='edit-week'){editingWeek=true;render('[name=day0]');}
  else if(a==='cancel-week'){editingWeek=false;render('[data-bp-action=edit-week]');}
  else if(a==='year'){const next=year+Number(v);if(next>=1900&&next<=9999)void act(async()=>{const r=verify(await api.read(next),next);availability=r;year=next;},'','[data-bp-action="year"]');}
  else if(a==='pto'){menu='pto';requestId=crypto.randomUUID();render('.bp-popup input[name="start"]');}
  else if(a==='remove-pto'&&availability?.pto.some(p=>p.id===b.dataset.id)&&confirm('Remove this personal time off entry?'))void act(async()=>{availability=verify(await api.remove(b.dataset.id,year));},'Time off removed.','[data-bp-action="pto"]');
 });
 on('change',e=>{
  if(!own||!current()||busy)return;const el=e.target;
  if(el.matches('[data-bp-email]')&&notifications?.email){const checked=el.checked,key=el.dataset.bpEmail;el.checked=notifications.email.events[key];setEmail(key,checked);return;}
  if(el.matches('[data-bp-notification]')&&notifications){const checked=el.checked,key=el.dataset.bpNotification;el.checked=key==='mention'?notifications.mention.mentionsEnabled:notifications.desktop.activity[key];if(key==='mention')setMention(checked,'[data-bp-notification=mention]');else setActivity(key,checked);return;}
  if(el.matches('[data-bp-region]')){saveRegion(el.dataset.bpRegion,el.value);return;}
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
 on('input',e=>{
  if(!own||!current()||busy)return;
  if(e.target.matches('[data-bp-combo]')){const k=e.target.dataset.bpCombo;const query=e.target.value;if(combo!==k){closeCombo();combo=k;}filterCombo(k,query);}
  const f=e.target.closest('[data-bp-form="password"]');if(f){f.querySelector('[type=submit]').disabled=!passwordValid(f);const b=f.elements.newPassword.value,c=f.elements.confirmation.value;f.querySelector('.bp-password-validation').textContent=c&&b!==c?'Passwords do not match.':'';}
 });
 on('submit',e=>{
  const f=e.target;if(!f.matches('[data-bp-form]'))return;e.preventDefault();if(!current()||!own||busy)return;
  const form=new FormData(f);
  if(f.dataset.bpForm==='channel'){
   const provider=f.dataset.provider;
   if(notificationBusy||!['teams','slack'].includes(provider)||channelSetup!==provider||notifications?.channels?.providers[provider]?.status!=='connected')return;
   const events=Object.fromEntries(emailKeys.map(k=>[k,form.has(k)]));
   void channelAction(provider,'preferences',null,events);return;
  }
  if(f.dataset.bpForm==='channel-team'&&channelSetup==='teams'){const id=String(form.get('teamId')||'');if(teamChoices.some(x=>x.id===id))void channelTarget('list',id);return;}
  if(f.dataset.bpForm==='channel-target'&&channelSetup==='teams'){const id=String(form.get('channelId')||'');if(selectedTeam&&channelChoices.some(x=>x.id===id))void channelTarget('select',selectedTeam,id);return;}
  if(f.dataset.bpForm==='password'){
   if(!passwordValid(f))return;
   const previous=f.elements.current.value,next=f.elements.newPassword.value;f.reset();
   void act(()=>api.password.change(previous,next),'Password updated successfully.','[name="current"]').then(ok=>{if(!ok&&current())render('[name="current"]');});return;
  }
  if(f.dataset.bpForm==='detail'&&f.dataset.key===editing){void commitEdit(null,'#bp-edit-'+editing);}
  else if(f.dataset.bpForm==='week'&&availability){const week=days.map((_,i)=>form.has('day'+i)?{start:form.get('start'+i),end:form.get('end'+i)}:null);if(!validWeek(week)){note('Each working day needs a start time before the end time.',true);return;}void act(async()=>{availability=verify(await api.preferences(availability.revision,{status:availability.status,theme:availability.theme,week},year));editingWeek=false;},'Working hours saved.','[data-bp-action=edit-week]');}
  else if(f.dataset.bpForm==='pto'&&availability){const start=form.get('start'),end=form.get('end'),name=String(form.get('name')||'').trim();if(!validPtoRange(start,end)||!name||name.length>80){note('Enter a name (up to 80 characters) and valid start/end dates, up to 366 days.',true);return;}const selectedYear=Number(start.slice(0,4));void act(async()=>{const r=verify(await api.add(requestId,start,end,name,selectedYear),selectedYear);availability=r;year=selectedYear;},'Personal time off saved.','[data-bp-action="pto"]');}

 });
 on('focusin',e=>{if(calendar&&e.target.matches('.bp-day'))paintRange(e.target.dataset.value);});
 on('keydown',e=>{
  if(e.key==='Escape'&&tipAnchor&&(tab==='sessions'||!tipAnchor.closest('[data-bp-action]'))){hideNotificationTip();e.preventDefault();e.stopPropagation();return;}
  if(e.key==='Escape')hideNotificationTip();
  if(tab==='notifications'&&!notificationBusy&&['ArrowDown','ArrowUp'].includes(e.key)&&e.target.closest('.bp-n-channel')){
   const menu=e.target.closest('.bp-n-channel').querySelector('.bp-n-menu');
   if(menu){const choices=[...menu.querySelectorAll('button')],i=choices.indexOf(e.target);e.preventDefault();choices[i<0?(e.key==='ArrowDown'?0:choices.length-1):(i+(e.key==='ArrowDown'?1:choices.length-1))%choices.length]?.focus();return;}
  }
  if(e.target.matches('[data-bp-combo]')&&!busy){
   const key=e.target.dataset.bpCombo;if(e.key==='Escape'&&combo){e.preventDefault();e.stopPropagation();closeCombo();return;}
   if(e.key==='Tab'){closeCombo();return;}
   if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){e.preventDefault();if(combo!==key){openCombo(key);return;}const opts=[...shell.querySelectorAll('#bp-region-list-'+key+' [role="option"]')];if(e.key==='Enter'){if(comboIndex>=0&&opts[comboIndex])saveRegion(key,opts[comboIndex].dataset.value);return;}
    if(opts.length){comboIndex=comboIndex<0?(e.key==='ArrowDown'?0:opts.length-1):(comboIndex+(e.key==='ArrowDown'?1:opts.length-1))%opts.length;opts.forEach((el,i)=>el.classList.toggle('bp-option-active',i===comboIndex));e.target.setAttribute('aria-activedescendant',opts[comboIndex].id);opts[comboIndex].scrollIntoView({block:'nearest'});}return;
   }
  }

  if(!busy&&e.target.matches('.bp-working [role=radio]')&&['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();const i=statuses.findIndex(s=>s[0]===e.target.dataset.value);const v=statuses[(i+(e.key==='ArrowRight'||e.key==='ArrowDown'?1:7))%8][0];saveStatus({status:v,statusStart:null,statusEnd:null});return;}
  if(e.key==='Enter'&&editing&&e.target.closest('[data-bp-form="detail"]')&&e.target.type!=='date'){e.preventDefault();void commitEdit(null,'#bp-edit-'+editing);return;}
  if(e.key==='Escape'&&channelSetup){if(notificationBusy)return;e.preventDefault();e.stopPropagation();const provider=channelSetup;channelSetup='';render('[data-bp-action="notification-connect"][data-value="'+provider+'"]');return;}
  if(e.key==='Escape'&&notificationMenu){e.preventDefault();e.stopPropagation();const focus=notificationMenu==='email'?'notification-email-menu':'notification-menu';notificationMenu='';render('[data-bp-action='+focus+']');return;}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(busy||notificationBusy)return;if(calendar){calendar=null;render('[data-bp-action="range-toggle"]');}else if(editing){const key=editing;editing='';note('');render('#bp-edit-'+key);}else if(editingWeek){editingWeek=false;note('');render('[data-bp-action=edit-week]');}else if(nested){nested='';redrawMenu();}else if(menu==='avatar'||menu==='status'){const trigger=menu==='status'?'status-badge':'avatar';menu=nested='';redrawMenu(true,trigger);}else if(menu){menu='';render(tab==='schedule'?'[data-bp-action="pto"]':'[data-bp-action="avatar"]');}else close();}
  if(e.key==='Tab'){const scope=shell.querySelector('.bp-popup')||shell;const controls=[...scope.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(x=>x.getClientRects().length&&!x.closest('[inert]'));if(controls.length&&e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1).focus();}else if(controls.length&&!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0].focus();}}
 });
 // Do not expose an unstyled dialog, run layout-dependent code, or start a
 // signed profile read until the scoped CSS has actually loaded.
 void ensureProfileStyles().then(()=>{
  if(!current())return;
  render('[data-bp-action="close"]');void load();if(tab==='notifications')void readNotifications();
 },()=>{
  if(!current())return;
  // A failed CSS request must leave a usable close control and allow retry
  // on the next open rather than strand the user in an empty overlay.
  Object.assign(host.style,{position:'fixed',inset:'0',zIndex:'12000',display:'grid',placeItems:'center',padding:'16px',background:'rgba(13,23,43,.52)'});
  Object.assign(shell.style,{width:'min(420px,100%)',padding:'24px',borderRadius:'12px',background:'var(--panel,#fff)',color:'var(--text,#263242)'});
  shell.innerHTML='<h2 id="bp-title">Profile unavailable</h2><p role="alert">Profile styles could not be loaded. Close and reopen the profile to try again.</p>'+button('Close','close');
  shell.querySelector('[data-bp-action="close"]')?.focus();
 });
 return ()=>{hideNotificationTip();disposed=true;events.abort();};
}
