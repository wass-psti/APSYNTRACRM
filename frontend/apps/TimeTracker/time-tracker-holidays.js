/** CP-TT-HOLIDAYS-01: Philippine holidays kept by HR, applied per office by clock-in GPS.
 * Indicators only. Nothing here changes hours, OT or pay.
 * Before the holiday migration, or after a failed read, the built-in national list is used.
 */
import {TT_PH_NATIONAL_HOLIDAYS} from '../../time-tracker-calendar.js';
import {manilaDay} from '../../time-tracker-overview.js';

export const TT_HOLIDAY_KINDS=Object.freeze({
 regular:Object.freeze({label:'Regular holiday',short:'Regular holiday',tone:'regular',rank:3}),
 special_non_working:Object.freeze({label:'Special non-working day',short:'Special non-working',tone:'special',rank:2}),
 special_working:Object.freeze({label:'Special working day',short:'Special working',tone:'working',rank:1})
});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const text=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max?v.trim():null;
const builtinKind={regular:'regular',special:'special_non_working',working:'special_working'};

/** The built-in national list (2026 and 2027 proclamations). */
export function builtinTimeTrackerHolidays(){
 return Object.freeze({source:'builtin',canManage:false,sites:Object.freeze([]),recordOffices:new Map(),
  holidays:Object.freeze(TT_PH_NATIONAL_HOLIDAYS.map(h=>Object.freeze({id:'builtin:'+h.day,day:h.day,name:h.name,
   kind:builtinKind[h.type]||'special_non_working',siteId:null,siteName:null,source:null})))});
}
/** Validate the signed server read; null when it does not match the signed scope. */
export function projectTimeTrackerHolidays(raw,{userId,workspaceId,boardId}={}){
 if(raw?.contract!=='tt-holidays-1'||raw.actorId!==userId||raw.workspaceId!==workspaceId||raw.boardId!==boardId||
  !Array.isArray(raw.holidays)||raw.holidays.length>5000||!Array.isArray(raw.sites)||raw.sites.length>200||
  raw.recordOffices===null||typeof raw.recordOffices!=='object'||Array.isArray(raw.recordOffices))return null;
 const sites=[];
 for(const s of raw.sites){if(!uuid.test(s?.id||'')||!text(s.name,80))return null;sites.push(Object.freeze({id:s.id,name:s.name.trim()}));}
 const holidays=[];
 for(const h of raw.holidays){
  if(!uuid.test(h?.id||'')||!isDay(h.day)||!text(h.name,120)||!TT_HOLIDAY_KINDS[h.kind]||
   !(h.siteId===null||uuid.test(h.siteId||'')))return null;
  holidays.push(Object.freeze({id:h.id,day:h.day,name:h.name.trim(),kind:h.kind,siteId:h.siteId,
   siteName:h.siteId?text(h.siteName,80)||'Office':null,source:text(h.source,300)}));
 }
 const recordOffices=new Map();
 for(const [record,site] of Object.entries(raw.recordOffices))if(typeof record==='string'&&uuid.test(site||''))recordOffices.set(record,site);
 return Object.freeze({source:'server',canManage:raw.canManage===true,sites:Object.freeze(sites),
  holidays:Object.freeze(holidays),recordOffices});
}
const strongest=(a,b)=>TT_HOLIDAY_KINDS[b.kind].rank-TT_HOLIDAY_KINDS[a.kind].rank||(a.siteId?1:0)-(b.siteId?1:0);
/** Holidays on a Philippine day; siteId adds that office's own holidays. 'all' includes every office. */
export function timeTrackerHolidaysOn(model,day,siteId=null){
 if(!model||!isDay(day))return [];
 return model.holidays.filter(h=>h.day===day&&(!h.siteId||siteId==='all'||h.siteId===siteId)).sort(strongest);
}
/** The holiday a log falls on, and the office that decided a local one. Null when none. */
export function timeTrackerRecordHoliday(model,row){
 if(!model||typeof row?.clockIn!=='string'||row.leave)return null;
 const day=manilaDay(row.clockIn);
 // Intern (OJT) logs are not GPS-matched to an office: national holidays only.
 const siteId=String(row.id||'').startsWith('ojt:')?null:model.recordOffices.get(String(row.id))||null;
 const list=timeTrackerHolidaysOn(model,day,siteId);
 if(!list.length)return null;
 const top=list[0],office=siteId?model.sites.find(s=>s.id===siteId)||null:null;
 return Object.freeze({day,name:top.name,kind:top.kind,label:TT_HOLIDAY_KINDS[top.kind].label,short:TT_HOLIDAY_KINDS[top.kind].short,
  tone:TT_HOLIDAY_KINDS[top.kind].tone,local:Boolean(top.siteId),siteName:top.siteName,
  basis:top.siteId?(office?office.name+' (from clock-in GPS)':top.siteName):'National',
  all:Object.freeze(list.map(h=>Object.freeze({name:h.name,kind:h.kind,siteName:h.siteName})))});
}
const cache=new WeakMap();
/** Add `holiday` to each log row, once per snapshot. */
export function withTimeTrackerHolidays(rows,model){
 if(!model||!Array.isArray(rows))return rows;
 let byRows=cache.get(model);
 if(!byRows){byRows=new WeakMap();cache.set(model,byRows);}
 if(byRows.has(rows))return byRows.get(rows);
 const out=Object.freeze(rows.map(row=>{const holiday=timeTrackerRecordHoliday(model,row);return holiday?Object.freeze({...row,holiday}):row;}));
 byRows.set(rows,out);
 return out;
}
/** Tooltip text for a log's holiday badge. */
export function timeTrackerHolidayTitle(h){
 if(!h)return '';
 return [h.name,h.label,h.basis,h.all?.length>1?'also '+h.all.slice(1).map(x=>x.name).join(', '):''].filter(Boolean).join(' · ');
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** HR "Manage holidays" dialog: the year's list, and one add/edit form at a time. */
export function renderTimeTrackerHolidayManager(model,{year,editing=null,busy=false,error=''}={}){
 if(!model?.canManage)return '';
 const y=Number.isInteger(year)?year:new Date().getUTCFullYear();
 const rows=model.holidays.filter(h=>h.day.startsWith(String(y)));
 const site=id=>model.sites.find(s=>s.id===id)?.name||'Office';
 const current=editing&&editing!=='new'?model.holidays.find(h=>h.id===editing)||null:null;
 const form=editing?'<form class="tt-holiday-form" data-tt-holiday-form'+(current?' data-id="'+esc(current.id)+'"':'')+'>'+
  '<h4>'+(current?'Change holiday':'Add a holiday')+'</h4>'+
  '<label>Date<input type="date" id="tt-holiday-day" name="tt-holiday-day" required value="'+esc(current?.day||'')+'"></label>'+
  '<label>Name<input type="text" id="tt-holiday-name" name="tt-holiday-name" required minlength="2" maxlength="120" value="'+esc(current?.name||'')+'" placeholder="e.g. Cebu City Charter Day"></label>'+
  '<label>Type<select id="tt-holiday-kind" name="tt-holiday-kind">'+Object.entries(TT_HOLIDAY_KINDS).map(([k,v])=>'<option value="'+k+'"'+((current?.kind||'regular')===k?' selected':'')+'>'+esc(v.label)+'</option>').join('')+'</select></label>'+
  '<label>Applies to<select id="tt-holiday-site" name="tt-holiday-site"><option value="">National · everyone</option>'+model.sites.map(s=>'<option value="'+esc(s.id)+'"'+(current?.siteId===s.id?' selected':'')+'>'+esc(s.name)+' only</option>').join('')+'</select></label>'+
  '<label>Proclamation or source <small>(optional)</small><input type="text" id="tt-holiday-source" name="tt-holiday-source" maxlength="300" value="'+esc(current?.source||'')+'" placeholder="e.g. Proclamation No. 1427, s. 2026"></label>'+
  '<label>Reason for the change <small>(kept in the audit trail)</small><input type="text" id="tt-holiday-reason" name="tt-holiday-reason" maxlength="500"></label>'+
  '<p class="tt-holiday-hint">An office holiday applies to Office-Base Duty clock-ins made inside that office\'s geofence. National holidays apply to everyone.</p>'+
  '<div class="tt-holiday-form-actions">'+(current?'<button type="button" class="tt-holiday-delete" data-action="tt-holiday-delete" data-id="'+esc(current.id)+'"'+(busy?' disabled':'')+'>Delete</button>':'<span></span>')+
  '<span><button type="button" data-action="tt-holiday-cancel"'+(busy?' disabled':'')+'>Cancel</button> <button type="submit" class="tt-holiday-save"'+(busy?' disabled':'')+'>'+(busy?'Saving…':'Save')+'</button></span></div></form>':'';
 return '<div class="tt-holiday-backdrop" data-action="tt-holiday-close"></div>'+
  '<section class="tt-holiday-dialog" role="dialog" aria-modal="true" aria-labelledby="tt-holiday-title">'+
  '<header><h3 id="tt-holiday-title">Holidays</h3><div class="tt-holiday-year"><button type="button" data-action="tt-holiday-year" data-step="-1" aria-label="Previous year">‹</button><strong>'+y+'</strong><button type="button" data-action="tt-holiday-year" data-step="1" aria-label="Next year">›</button></div>'+
  '<button type="button" class="tt-holiday-x" data-action="tt-holiday-close" aria-label="Close holidays">×</button></header>'+
  '<p class="tt-holiday-intro">Philippine holidays used for the Calendar, Log and Reports. Every change records who made it and why.</p>'+
  (error?'<p class="tt-holiday-error" role="alert">'+esc(error)+'</p>':'')+
  '<div class="tt-holiday-body"><div class="tt-holiday-list"><div class="tt-holiday-list-head"><span>'+rows.length+' in '+y+'</span><button type="button" data-action="tt-holiday-new"'+(busy?' disabled':'')+'>+ Add holiday</button></div>'+
  (rows.length?'<ul>'+rows.map(h=>'<li'+(h.id===editing?' class="is-editing"':'')+'><button type="button" data-action="tt-holiday-edit" data-id="'+esc(h.id)+'"><time datetime="'+esc(h.day)+'">'+esc(new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',weekday:'short'}).format(new Date(h.day+'T00:00:00Z')))+'</time>'+
   '<strong>'+esc(h.name)+'</strong><span class="tt-holiday-kind tt-holiday-kind-'+TT_HOLIDAY_KINDS[h.kind].tone+'">'+esc(TT_HOLIDAY_KINDS[h.kind].short)+'</span><small>'+esc(h.siteId?site(h.siteId)+' only':'National')+'</small></button></li>').join('')+'</ul>':
   '<p class="tt-holiday-empty">No holidays recorded for '+y+'.</p>')+'</div>'+form+'</div></section>';
}
