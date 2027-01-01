import {filterColumns,matchesFilters} from './toolbar-filter.js';
import {searchColumns,createSearchIndex,matchesBoardColumns} from './toolbar-search-sort.js';
import {gridXlsx} from './activity-export.js';
import {genericBoardColumns,cellColumn,visibleValue} from '../inline/inline-items.js';
import {boardValues} from '../columns/derived-values.js';
const icon=(body,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const closeIcon=icon('<path d="m6 6 12 12M18 6 6 18"/>',20);
const infoIcon=icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>');
export function boardExportRows(detail,{toolbarFilters=null,query='',searchKeys=null,person='',status='',primaryTitle='Item',columnLabels={},minimal=false,hiddenVirtual=[]}={}){
 const columns=genericBoardColumns(detail,{primaryTitle,columnLabels,minimal,hiddenVirtual}).filter(c=>c.key!=='actions');
 const q=String(query).trim().toLocaleLowerCase();
 const groups=new Map((detail.groups||[]).map(g=>[g.id,g.title||g.name||'Ungrouped']));
 const members=new Map((detail.members||[]).map(m=>[String(m.user_id||m.id),m.display_name||m.name||m.email||'Assigned member']));
 const values=new Map(boardValues(detail).map(v=>[`${v.item_id}:${v.column_id}`,v]));
 const defs=columns.map(c=>cellColumn(detail,c.key));
 const searchIndex=Array.isArray(searchKeys)&&q?createSearchIndex(detail,searchColumns(detail,columns)):null;
 const facetColumns=filterColumns(searchColumns(detail,columns));
 const facetIndex=toolbarFilters?createSearchIndex(detail,facetColumns.filter(c=>c.key!=='__group')):null;
 const facetGroups=new Map((detail.groups||[]).map(g=>[g.id,g]));
 const items=(detail.items||[]).filter(i=>i.board_id===detail.board.id&&!i.archived_at&&(!toolbarFilters||matchesFilters(i,toolbarFilters,facetColumns,facetIndex,facetGroups))&&(!q||(searchIndex?matchesBoardColumns(searchIndex,i.id,searchKeys,q):String(i.title||'').toLocaleLowerCase().includes(q)))&&(!person||String(i.assignee_id||'')===person)&&(!status||String(i.status||'')===status));
 if(items.length>2000)throw Error('Export is limited to 2,000 matching items. Apply filters and try again.');
 const rows=[['Group',...columns.map(c=>c.title)],...items.map(i=>[groups.get(i.group_id)||'Ungrouped',...columns.map((c,j)=>{
  const def=defs[j];const val=c.key==='record'?i.title:c.key==='status'?i.status:c.key==='owner'?i.assignee_id:c.key==='due'?i.due_date:values.get(`${i.id}:${c.key.slice(4)}`)?.value;
  if(val==null||val==='')return '';
  if(c.key==='owner'||def?.data_type==='people')return members.get(String(val))||'Assigned member';
  if(c.key==='record'||c.key==='status'||c.key==='due')return String(val);
  return visibleValue(val,def?.data_type||'text',def?.config,values.get(`${i.id}:${c.key.slice(4)}`)?.item_id_sequence);
 })])];
 return rows;
}
export function boardExcelXlsx(detail,filters){return gridXlsx(boardExportRows(detail,filters),'Board');}
export function renderBoardExcel({updates=false,subitems=false,email=false,showEmail=true,info=''}={}){
 const check=(key,label,enabled,checked=false)=>`<label class="mb-excel-check${enabled?'':' is-unavailable'}" ${enabled?'':'title="Not available in the current CRM export"'}><input type="checkbox" name="${key}" ${enabled?'':'disabled'} ${enabled&&checked?'checked':''}><span class="mb-excel-box" aria-hidden="true">${icon('<path d="m5 12 4 4 10-10"/>',12)}</span><span>${label}</span></label>`;
 return `<button type="button" class="mb-excel-close" aria-label="Close" data-excel-close>${closeIcon}</button><h2 id="mb-excel-title" tabindex="-1">Export to Excel</h2><div class="mb-excel-options"><h3>What to include?</h3>${check('updates','Updates',updates)}${check('subitems','Subitems',subitems,true)}</div>${showEmail?`<div class="mb-excel-email"><div><h3>Email me a copy</h3><p>${email?'The download link remains active for 60 minutes.':'Email delivery is not available yet.'}</p></div><label class="mb-excel-switch${email?'':' is-unavailable'}"><span>No</span><input type="checkbox" role="switch" name="email" aria-label="Email me a copy" ${email?'':'disabled'}><span class="mb-excel-track" aria-hidden="true"></span><span>Yes</span></label></div>`:''}<div class="mb-excel-info">${infoIcon}<div>${info?esc(info):'Your export will include applied Filters. Other display settings (e.g Sort, Group by..) are not supported.'}<button type="button" class="mb-excel-learn" aria-expanded="false">Learn more</button><p class="mb-excel-more" hidden>Exports active ordinary board items and their available columns, using selected-column search, person, status, quick and advanced filters. Hidden column layout, sort and group display preferences are not exported. ${updates&&subitems?'':'Updates and subitems are not currently supported.'}</p></div></div><p class="mb-excel-error" role="alert" hidden></p><footer><button type="button" class="mb-excel-submit">Export</button></footer>`;
}
export function closeInvalidBoardExcel(doc){const d=doc.querySelector('dialog.mb-excel-dialog');if(d?.open&&!d.excelAuthorized?.())d.close();}
export function openBoardExcel(doc,{authorized,load,capabilities={}}={}){
 if(!doc?.body||!authorized?.()||typeof load!=='function')return null;
 const existing=doc.querySelector('dialog.mb-excel-dialog');if(existing)return existing;
 const d=doc.createElement('dialog');d.className='mb-excel-dialog';d.setAttribute('aria-labelledby','mb-excel-title');d.setAttribute('data-aps-input-native','');d.excelAuthorized=authorized;d.innerHTML=renderBoardExcel(capabilities);doc.body.append(d);
 const $=s=>d.querySelector(s);let busy=false;
 d.addEventListener('close',()=>{d.remove();doc.querySelector('.mb-board-options-trigger')?.focus();},{once:true});
 $('[data-excel-close]').addEventListener('click',()=>d.close());
 $('.mb-excel-learn').addEventListener('click',e=>{const more=$('.mb-excel-more');more.hidden=!more.hidden;e.currentTarget.setAttribute('aria-expanded',String(!more.hidden));});
 $('.mb-excel-submit').addEventListener('click',async()=>{
  if(busy||!authorized())return;busy=true;const btn=$('.mb-excel-submit'),err=$('.mb-excel-error');btn.disabled=true;btn.textContent='Exporting…';err.hidden=true;
  try{const result=await load({updates:$('[name=updates]').checked,subitems:$('[name=subitems]').checked,email:$('[name=email]')?.checked===true});if(!d.open||!authorized())return;
   const w=doc.defaultView,url=w.URL.createObjectURL(new w.Blob([result.bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=doc.createElement('a');a.href=url;a.download=result.filename;doc.body.append(a);a.click();a.remove();w.setTimeout(()=>w.URL.revokeObjectURL(url),1000);d.close();
  }catch(e){if(d.open&&authorized()){err.textContent=e?.message==='Export is limited to 2,000 matching items. Apply filters and try again.'?e.message:'Export could not be completed. Check your board access and retry.';err.hidden=false;}}
  finally{busy=false;if(d.open){btn.disabled=false;btn.textContent='Export';}}
 });
 d.showModal();$('#mb-excel-title').focus();return d;
}
