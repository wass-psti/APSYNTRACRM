/**
 * Native CRM list: existing board identity and signed per-item commercial reads.
 * No storage, separate login, demo data, pricing fallback or write transport.
 * The Add Material form and Details/Tasks/Activity drawer remain CRM-owned.
 */
import {reconcileBoard,COMMERCIAL_FIELDS} from './reconcile.js';
import {lucideIconMarkup} from '../../lucide-icon-system.js?v=cp-crm-icon-01';
import {materialTrackerRows,filterMaterialTrackerRows} from '../../material-sourcing-tracker.js';
import {readProtectedSourcingItem} from '../../material-sourcing-application.js';
import {MATERIAL_SOURCING_GROUP} from '../../material-sourcing-schema-plan.js';
import {renderMaterialSourcingAddMaterial} from '../../material-sourcing-add-material.js?v=cp-ms-crm-11a2';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat('en-PH').format(n);
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?
 new Date(value).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'—';
const money=value=>typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat('en-PH',{minimumFractionDigits:2,maximumFractionDigits:8}).format(value):'—';
export const nativeColumns=Object.freeze([
 ['name','Part number','identity'],['created','Created','identity'],
 ['legacySelling','Selling price (VAT-ex, stored)','commercial'],['requestor','Requestor ID','commercial'],
 ['source','Source type','public'],['rfq','RFQ ref no','public'],['description','Description','public'],['brand','Brand','public'],
 ['vendor','Vendor','commercial'],['account','Account','commercial'],['supplierPo','Supplier PO','commercial'],
 ['quantity','Qty','public'],['buyingPrice','Buying price','commercial'],['currency','Currency','commercial'],
 ['php','PHP equiv','derived'],['usd','Ex. USD','commercial'],['eur','Ex. EUR','commercial'],
 ['shipping','Shipping','commercial'],['shipCurrency','Ship. cur','commercial'],['shipPhp','Ship. PHP/unit','derived'],
 ['landed','Landed cost','derived'],['totalLanded','Total landed','derived'],
 ['leadWeeks','Lead (wks)','public'],['requiredDate','Date required','public']
]);
// Production columns: saved calculated prices, not legacy manual selling values.
export const operationalColumns=Object.freeze(nativeColumns.filter(([key])=>key!=='legacySelling').flatMap(column=>{
 const [key]=column;
 if(key==='created')return [column,['selling','Selling VAT-ex/unit','derived']];
 if(key==='requestor')return [[key,'Requestor Account Name','creator']];
 if(key==='shipping')return [[key,'Shipping/unit','commercial']];
 if(key==='usd')return [[key,'Stored USD rate','reference-rate']];
 if(key==='eur')return [[key,'Stored EUR rate','reference-rate']];
 if(key==='totalLanded')return [column,['vatIn','Total selling VAT-in','derived']];
 return [column];
}));
const moneyKeys=new Set(['legacySelling','buyingPrice','shipping','usd','eur']);
function card(label,value,icon,note='',sourceFilter=null,financialKey=null){
 const tag=sourceFilter?'button':'article';
 const attrs=sourceFilter?' type="button" data-action="mrh-native-source" data-source="'+escape(sourceFilter.source)+'" aria-pressed="'+sourceFilter.active+'"':'';
 return '<'+tag+' class="ms-native-metric"'+attrs+'><i aria-hidden="true"'+(['₱','+'</small><strong'+(financialKey?' data-ms-financial-value="'+financialKey+'"':'')+'>'+escape(value)+'</strong>'+(note?'<small>'+escape(note)+'</small>':'')+'</div></'+tag+'>';
}
function sourceDistribution(local,imported,unknown){
 const total=local+imported+unknown;
 const first=total?100*local/total:0;
 const second=total?100*imported/total:0;
 const arc=(tone,length,offset)=>'<circle class="ms-native-ring-'+tone+'" cx="50" cy="50" r="36" pathLength="100" stroke-dasharray="'+length+' '+(100-length)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 50 50)"/>';
 return '<article class="ms-native-metric ms-native-distribution"><svg viewBox="0 0 100 100" role="img" aria-label="Materials by source, by record count: Local '+local+', Import '+imported+', Unspecified '+unknown+'"><circle class="ms-native-ring-base" cx="50" cy="50" r="36"/>'+
  (total?arc('local',first,0)+arc('import',second,first):'')+'</svg><div><small>Materials by source</small>'+
  [['local','Local',local],['import','Import',imported],['unknown','Unspecified',unknown]].map(([tone,label,count])=>'<div class="ms-native-legend"><span class="ms-native-dot-'+tone+'" aria-hidden="true">●</span> '+label+': <b>'+fmt(count)+'</b></div>').join('')+
  '<small>Record count, not cost</small></div></article>';
}
function publicCell(record,key){
 const value=record.publicValues[key];
 if(value?.state!=='present')return {display:'—',sort:'',title:value?.state==='unsupported'?'Historical value requires reconciliation':value?.state==='unavailable'?'Field unavailable':'Not recorded'};
 return {display:value.value,sort:value.value,title:'Stored board value'};
}
// Account labels are presentation only; the persisted creator ID is never replaced.
const accountName=value=>typeof value==='string'&&value.trim()?value.trim():null;
function rowMarkup(record,overdue,canArchive,automatic=false,creatorId=null,creatorName=null,ordinaryOnly=false,canViewCommercial=!ordinaryOnly,canViewProcurement=!ordinaryOnly){
 return '<tr data-ms-item="'+escape(record.id)+'">'+(ordinaryOnly?nativeColumns.filter(([,,kind])=>kind==='identity'||kind==='public'):automatic?operationalColumns:nativeColumns).map(([key,,kind])=>{
  if(key==='name'){
   const readActions=(canViewCommercial?(automatic?'<span hidden data-ms-auto-commercial data-id="'+escape(record.id)+'"></span>':'<button type="button" class="ms-native-read" data-action="mrh-native-commercial" data-id="'+escape(record.id)+'" aria-label="Load commercial values for '+escape(record.name)+'">Load costs</button>'):'')+
    (canViewProcurement?'<button type="button" class="ms-native-read" data-action="mrh-native-procurement" data-id="'+escape(record.id)+'" data-material="'+escape(record.name)+'" aria-label="Open procurement for '+escape(record.name)+'">RFQ &amp; procurement</button>':'');
   return '<td data-ms-col="name" class="ms-native-item-cell" data-ms-sort="'+escape(record.name)+'">'+
    '<div class="ms-native-item-main"><span class="ms-native-item-marker" aria-hidden="true"></span><div class="ms-native-item-copy">'+
    '<button type="button" class="mrh-part-link" data-action="board-item-detail" data-id="'+escape(record.id)+'">'+escape(record.name)+'</button>'+
    '<small>Material record</small></div></div>'+
    '<div class="ms-native-item-actions">'+readActions+
    (canArchive?'<button type="button" class="ms-native-read" data-action="mrh-native-archive" data-id="'+escape(record.id)+'" aria-label="Archive material '+escape(record.name)+'">Archive</button>':'')+
    '</div><span class="ms-native-row-status" data-ms-row-status role="status"></span>'+
    (ordinaryOnly?'':'<small class="ms-native-row-status ms-native-pricing-state" data-ms-pricing-state>Pricing not loaded</small>')+
    (automatic||ordinaryOnly?'':'<small class="ms-native-row-status">Calculated selling (VAT-ex/unit): <span data-ms-derived="selling">—</span></small>')+'</td>';
  }
  if(key==='created')return '<td data-ms-col="created" class="ms-native-created-cell" data-ms-sort="'+escape(record.createdAt||'')+'">'+escape(date(record.createdAt))+'</td>';
  if(kind==='creator')return '<td data-ms-col="requestor" class="ms-native-requestor-cell"'+(creatorId&&!creatorName?' data-ms-requestor-id="'+escape(creatorId)+'"':'')+' title="Original item creator account name">'+escape(creatorName||(creatorId?'Account name unavailable':'—'))+'</td>';
  if(kind==='reference-rate')return '<td data-ms-col="'+key+'" data-ms-reference-rate="'+key+'" title="Current FOREX reference rate; saved rates remain in pricing history">—</td>';
  if(kind==='commercial')return '<td data-ms-col="'+key+'" data-ms-commercial="'+key+'" title="Stored material cost">—</td>';
  if(kind==='derived')return '<td data-ms-col="'+key+'" data-ms-derived="'+key+'" title="Saved authoritative pricing">—</td>';
  const value=publicCell(record,key);
  const body=key==='source'&&['Local','Import'].includes(value.display)?'<span class="mrh-source '+value.display.toLowerCase()+'">'+escape(value.display)+'</span>':escape(value.display);
  return '<td data-ms-col="'+key+'" data-ms-sort="'+escape(value.sort)+'" title="'+escape(value.title)+'">'+body+(key==='requiredDate'&&overdue?' <span class="mrh-overdue-label">Overdue</span>':'')+'</td>';
 }).join('')+'</tr>';
}// Match the established CRM lazy native-style delivery pattern. The entry
// document retains its single deterministic stylesheet; only this route adds
// the scoped reference styles, once per document.
export function ensureNativeMaterialSourcingStyles(doc){
 const href=new URL('./native-screen.css?v=cp-ms-crm-10a-soft-lines',import.meta.url).href;
 const existing=Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).find(link=>link.href===href);
 if(existing)return existing;
 const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);return link;
}
export function renderNativeMaterialSourcing(detail,filters={},now=new Date(),options={}){
 // The caller supplies the current signed workspace, never a URL or stored actor.
 let projection;
 try{projection=reconcileBoard(detail,{workspaceId:options.workspaceId});}
 catch{return '<section class="panel" role="alert">Material Sourcing board data is unavailable. Refresh the current workspace.</section>';}
 const ordinaryOnly=options.ordinaryOnly===true;
 const automatic=options.automatic===true;
 const features=options.featureCapabilities||{
  canViewMaterials:true,canOpenAddMaterial:true,canCreateMaterial:!ordinaryOnly&&options.canCreate===true,
  canImportMaterials:!ordinaryOnly&&options.canCreate===true,
  canBatchOperations:!ordinaryOnly&&options.canCreate===true,
  canArchiveRestore:!ordinaryOnly&&(options.canArchiveRestore??options.canCreate)===true,
  canViewCommercial:!ordinaryOnly,canViewProcurement:!ordinaryOnly,
  canViewSupplierReferences:!ordinaryOnly
 };
 const adding=options.view==='add'&&features.canOpenAddMaterial===true;
 options={...options,canCreate:features.canCreateMaterial===true,canArchiveRestore:features.canArchiveRestore===true};
 const archivedIds=new Set(projection.deferred.filter(row=>row.reason==='archived'&&row.groupId===MATERIAL_SOURCING_GROUP.id).map(row=>row.id));
 const archivedRows=detail.items.filter(row=>archivedIds.has(row.id));
 const all=materialTrackerRows(detail,{today:now}),shown=filterMaterialTrackerRows(all,filters);
 const byId=new Map(projection.records.map(record=>[record.id,record]));
 const creatorById=new Map(detail.items.map(item=>[item.id,item.created_by]));
 const accountNames=new Map((detail.members||[]).map(member=>[member.user_id,accountName(member.display_name)]));
 const records=shown.map(row=>({record:byId.get(row.id),overdue:row.overdue})).filter(x=>x.record);
 const local=all.filter(row=>row.source==='Local').length,imported=all.filter(row=>row.source==='Import').length,unknown=all.length-local-imported;
 const heading=projection.itemsComplete?'Total items':'Loaded items';
 const filterOptions=[['all','All sources'],['Local','Local'],['Import','Import'],['Unknown','Unspecified']];
 const metricFilter=source=>adding?null:{source,active:filters.source===source};
 const columns=ordinaryOnly?nativeColumns.filter(([,,kind])=>kind==='identity'||kind==='public'):automatic?operationalColumns:nativeColumns;
 const headings=columns.map(([key,label,kind])=>'<th scope="col" data-ms-col="'+key+'">'+
  (kind==='identity'||kind==='public'?'<button type="button" data-action="mrh-native-sort" data-column="'+key+'" aria-label="Sort by '+escape(label)+'">'+escape(label)+' '+lucideIconMarkup('arrow-up-down',{size:14})+'</button>':escape(label))+'</th>').join('');
 const tabActions='<div class="ms-native-tabs mrh-tracker-viewtabs" role="group" aria-label="Material actions">'+
  (adding?'<button type="button" data-action="mrh-show-items">All items</button><span class="mrh-active-view" aria-current="page">Add Material</span>':'<span class="mrh-active-view" aria-current="page">All items <span class="ms-native-view-count">'+fmt(all.length)+'</span></span>'+(features.canOpenAddMaterial?'<button type="button" data-action="mrh-add-view">+ Add Material</button>':''))+
  (features.canImportMaterials===true&&!adding?'<button type="button" data-action="mrh-native-import">Bulk Import</button>':'')+
  (features.canBatchOperations===true&&!adding?'<button type="button" data-action="mrh-native-batch">Batch operations</button>':'')+
  (features.role&&features.canViewMaterials===true&&!adding?'<button type="button" data-ms-request-view="mine" aria-pressed="false">My Requests</button><button type="button" data-ms-request-view="queue" aria-pressed="false">'+(features.role==='WAREHOUSE'?'Release Queue':'Request Queue')+'</button>':'')+
  (adding||!features.canViewSupplierReferences?'':'<button type="button" data-action="mrh-native-procurement-references" aria-expanded="false" aria-controls="ms-procurement-references">Supplier &amp; PO references</button>')+'</div>';
 const listContent=adding?
  '<div class="mrh-add-app ms-native-add"><div class="mrh-add-canvas">'+renderMaterialSourcingAddMaterial(detail,{canCreate:options.canCreate===true,showSetup:false})+'</div></div>':
  '<section class="ms-native-list-panel" aria-label="All items">'+
   '<div class="ms-native-list-header"><div><span class="ms-native-eyebrow">MATERIAL REGISTER</span><h3>All items</h3><p>'+(ordinaryOnly?'Review material details, sourcing information and delivery requirements.':'Review material details, sourcing information, commercial values and delivery requirements.')+'</p></div>'+
   '<div class="ms-native-list-summary"><strong>'+fmt(records.length)+'</strong><span>shown of '+fmt(all.length)+' items</span></div></div>'+
   tabActions+
   '<section class="ms-request-lifecycle" data-ms-request-lifecycle aria-label="Material requests" hidden></section>'+
   '<section class="ms-native-surface ms-procurement-workflow" aria-label="RFQ and procurement workflow" data-ms-procurement-workflow hidden></section>'+
   '<section id="ms-procurement-references" class="ms-native-surface" aria-label="Procurement references" data-ms-procurement-references hidden></section>'+
   '<div class="ms-native-surface ms-native-list-surface"><div class="mrh-tracker-controls ms-native-list-toolbar">'+
   '<label class="mrh-search-field"><span class="sr-only">Search materials</span><input type="search" id="mrh-tracker-search" placeholder="Search materials, part numbers, brands or RFQs…" maxlength="120" value="'+escape(filters.search||'')+'"></label>'+
   '<label class="mrh-source-filter"><span class="sr-only">Source Type</span><select id="mrh-tracker-source">'+filterOptions.map(([value,label])=>'<option value="'+value+'"'+((filters.source||'all')===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   '<label class="mrh-tracker-overdue"><input type="checkbox" id="mrh-tracker-overdue"'+(filters.overdue?' checked':'')+'> <span>Overdue only</span></label>'+
   '<button type="button" class="mrh-export-csv" data-action="mrh-export-csv" title="Export only loaded public fields">⇩ Export CSV</button>'+
   '<span class="mrh-loaded-count" role="status">'+records.length+' of '+all.length+' loaded</span></div>'+
   '<div class="ms-native-table-caption"><span class="ms-native-table-caption-title">MAIN GROUP <b>'+fmt(all.length)+'</b></span><small>'+(ordinaryOnly?'Scroll horizontally to view material columns':'Scroll horizontally to view all sourcing and commercial columns')+'</small></div>'+
   '<div class="ms-native-table-scroll mrh-tracker-table-scroll" role="region" aria-label="Horizontally scrollable materials table" tabindex="0"><table class="ms-native-table mrh-tracker-table"><thead><tr>'+headings+'</tr></thead><tbody>'+
   '<tr class="mrh-group-row"><th scope="rowgroup" colspan="'+columns.length+'"><span class="ms-native-group-label">'+lucideIconMarkup('package',{size:15})+' '+escape(projection.records[0]?.group||'Main group')+'</span><span class="mrh-group-count">'+fmt(all.length)+' materials</span></th></tr>'+
   (records.length?records.map(({record,overdue})=>rowMarkup(record,overdue,options.canArchiveRestore===true,automatic,creatorById.get(record.id),accountNames.get(creatorById.get(record.id)),ordinaryOnly,features.canViewCommercial===true,features.canViewProcurement===true)).join(''):'<tr><td class="ms-native-empty-state" colspan="'+columns.length+'"><strong>No matching materials</strong><span>Adjust the search or filters to see more records.</span></td></tr>')+
   '</tbody></table></div></div>'+
   '<details class="ms-native-surface ms-native-archived" aria-label="Archived materials"><summary><span>Archived materials ('+fmt(archivedRows.length)+(projection.itemsComplete?'':' loaded')+')</span><span class="ms-native-archived-count">View archive</span></summary>'+
   (archivedRows.length?'<ul>'+archivedRows.map(row=>'<li><span><strong>'+escape(row.title)+'</strong><small>Archived '+escape(date(row.archived_at))+'</small></span>'+(options.canArchiveRestore===true?'<button type="button" class="secondary" data-action="mrh-native-restore" data-id="'+escape(row.id)+'" aria-label="Restore material '+escape(row.title)+'">Restore</button>':'')+'</li>').join('')+'</ul>':'<p>No archived Main group materials in the loaded records.</p>')+'</details>'+
  '</section>';
 return '<section class="mrh-tracker ms-native-sourcing ms-native-sourcing--redesign'+(adding?' ms-native-sourcing--add':'')+'" aria-label="Material Sourcing application">'+
  '<header class="ms-native-header"><div class="ms-native-brand"><span class="ms-native-logo" aria-hidden="true">◈</span><div><span class="ms-native-eyebrow">PROCUREMENT WORKSPACE</span><h2>Material Sourcing</h2><p>Materials, supplier pricing and procurement tracking</p></div></div>'+
  '<div class="ms-native-header-actions">'+(adding?'':'<button type="button" class="secondary" data-action="refresh-board" aria-label="Refresh Material Sourcing">'+lucideIconMarkup('refresh-cw',{size:16})+' Refresh</button>')+'</div></header>'+
  '<div class="ms-native-body"><details class="ms-native-metrics-panel" open><summary><span>Key metrics</span><small>Current sourcing overview</small></summary><div class="ms-native-metrics">'+
  card(heading,fmt(all.length),'package')+
  (features.canViewCommercial?card('Total buying (PHP)','—','₱','Current complete pricing only',null,'buying'):'')+
  card('Local',fmt(local),'map-pin','',metricFilter('Local'))+card('Import',fmt(imported),'package-open','',metricFilter('Import'))+
  (features.canViewCommercial?
   card(automatic?'USD / PHP':'Captured USD rate','—','$',automatic?'FOREX board':'Provider reference',null,'usd')+
   card(automatic?'EUR / PHP':'Captured EUR rate','—','€',automatic?'FOREX board':'Provider reference',null,'eur'):'')+
  sourceDistribution(local,imported,unknown)+'</div></details>'+
  (features.canViewCommercial?'<div class="ms-native-rates"><span class="ms-native-rates-label">'+lucideIconMarkup('arrow-left-right',{size:15})+' FOREX reference</span><small data-ms-fx-summary>Latest FOREX board rates have not loaded.</small></div>':'')+
  (adding||automatic||ordinaryOnly?'':'<section class="ms-native-surface" aria-label="Authoritative financial totals"><div class="ms-native-header-actions"><button type="button" class="secondary" data-action="mrh-native-pricing">Refresh pricing</button><span role="status" data-ms-pricing-status>Financial data not loaded.</span></div><p data-ms-coverage>Financial coverage not loaded.</p><div class="ms-native-metrics">'+card('Total shipping (PHP)','—','₱','',null,'shipping')+card('Total landed (PHP)','—','₱','',null,'landed')+card('Total selling (VAT-in)','—','₱','',null,'sellingVatIn')+'</div></section>')+
  (!projection.itemsComplete?'<p class="mrh-data-warning ms-native-warning" role="status">Partial board page: counts, filters and exports apply to loaded records only.</p>':'')+
  (projection.deferred.length?'<p class="mrh-data-warning ms-native-warning" role="status">Other-group or archived records are outside the current sourcing projection; their identities remain unchanged.</p>':'')+
  (projection.missingPublicFields.length?'<p class="mrh-data-warning ms-native-warning" role="status">Some sourcing fields are not available in this board projection.</p>':'')+
  (adding?tabActions:'')+
  listContent+
  '<p class="ms-native-note">'+(ordinaryOnly?'Ordinary material records. Commercial data and editing retain their existing independent access requirements.':automatic?'Totals reflect saved pricing. Stored USD/EUR rate columns show current Key Metrics FOREX references; the actual saved exchange rates remain in pricing history. Commercial values are not included in public CSV.':'Main group is preserved. Load costs reads only the selected item through the existing signed contract. Stored manual selling prices remain separate from calculated pricing. Refresh pricing for board-wide saved calculations. Bulk Import reviews CSV/XLSX rows before creating materials. Commercial values are not included in public CSV.')+'</p></div></section>';
}/** DOM-only sorting of loaded public fields; no write, storage, or commercial sorting. */
export function sortNativeMaterials(button){
 const table=button.closest('table.ms-native-table'),key=button.dataset.column;
 if(!table||!nativeColumns.some(([k,,kind])=>k===key&&(kind==='public'||kind==='identity')))return false;
 const head=button.closest('th'),asc=head.getAttribute('aria-sort')!=='ascending';
 for(const th of table.querySelectorAll('th[aria-sort]'))th.removeAttribute('aria-sort');
 head.setAttribute('aria-sort',asc?'ascending':'descending');
 const rows=[...table.querySelectorAll('tbody tr[data-ms-item]')],collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
 const val=row=>row.querySelector('[data-ms-col="'+key+'"]')?.dataset.msSort||'';
 rows.sort((a,b)=>{
  const x=val(a),y=val(b);
  if(!x||!y)return x? -1:y?1:0;
  const cmp=['quantity','leadWeeks'].includes(key)?Number(x)-Number(y):collator.compare(x,y);
  return asc?cmp:-cmp;
 });
 const tbody=table.tBodies[0];for(const row of rows)tbody.append(row);
 return true;
}
/** Explicit signed single-item request. Never cache or persist commercial values. */
export async function loadNativeCommercialRow(button,{api,auth,workspaceId,boardId,isCurrent}){
 const row=button.closest('tr[data-ms-item]'),itemId=button.dataset.id;
 if(!row||row.dataset.msItem!==itemId||(button.disabled&&!button.hasAttribute?.('data-ms-auto-commercial'))||!isCurrent())return false;
 const status=row.querySelector('[data-ms-row-status]');
 const current=()=>row.isConnected&&button.isConnected&&isCurrent();
 const clear=()=>{for(const cell of row.querySelectorAll('[data-ms-commercial]')){cell.textContent='—';cell.title='Stored material cost';}};
 clear();button.disabled=true;status.textContent='Loading…';
 try{
  const cells=await readProtectedSourcingItem({api,auth,workspaceId,boardId,itemId});
  if(!current())return false;
  for(const cell of row.querySelectorAll('[data-ms-commercial]')){
   const key=cell.dataset.msCommercial,value=cells[COMMERCIAL_FIELDS[key]]?.value;
   cell.textContent=value===undefined?'—':moneyKeys.has(key)?money(value):String(value);
   cell.title=value===undefined?'Not recorded':'Stored signed value; not a calculated total';
  }
  status.textContent=button.hasAttribute?.('data-ms-auto-commercial')?'':Object.keys(cells).length?'Stored values loaded':'Signed read verified; no stored commercial values.';
  button.textContent='Reload costs';return true;
 }catch{
  if(current()){clear();status.textContent=button.hasAttribute?.('data-ms-auto-commercial')?'Commercial values unavailable.':'Commercial values unavailable. Retry.';}
  return false;
 }finally{if(current())button.disabled=false;}
}

// The already-authorized MRH directory covers eligible creators not in the board shell.
// No additional request when all names were resolved during initial rendering.
export async function loadRequestorAccountNames(host,{api,workspaceId,isCurrent}){
 const cells=[...host.querySelectorAll('[data-ms-requestor-id]')];
 if(!cells.length||!host.isConnected||!isCurrent())return;
 try{
  const members=await api.rpc('material_request_hub_directory',{p_workspace_id:workspaceId});
  if(!host.isConnected||!isCurrent()||!Array.isArray(members))return;
  const names=new Map(members.map(member=>[member.id,member.name===member.email?null:accountName(member.name)]));
  for(const cell of cells){
   const name=names.get(cell.dataset.msRequestorId);
   if(name&&cell.isConnected)cell.textContent=name;
  }
 }catch{/* Keep the explicit unavailable label; commercial reads continue independently. */}
}

// Bounded concurrent signed reads; no durable cache or new permission.
export async function loadOperationalCommercial(host,scope){
 const rows=[...host.querySelectorAll('[data-ms-auto-commercial]')];
 let next=0;
 async function worker(){
  while(next<rows.length&&host.isConnected&&scope.isCurrent()){
   const row=rows[next++];await loadNativeCommercialRow(row,scope);
  }
 }
 await Promise.all([loadRequestorAccountNames(host,scope),...Array.from({length:Math.min(3,rows.length)},worker)]);
}
,'€','L'].includes(icon)?escape(icon):lucideIconMarkup(icon,{size:18}))+'</i><div><small>'+escape(label)+'</small><strong'+(financialKey?' data-ms-financial-value="'+financialKey+'"':'')+'>'+escape(value)+'</strong>'+(note?'<small>'+escape(note)+'</small>':'')+'</div></'+tag+'>';
}
function sourceDistribution(local,imported,unknown){
 const total=local+imported+unknown;
 const first=total?100*local/total:0;
 const second=total?100*imported/total:0;
 const arc=(tone,length,offset)=>'<circle class="ms-native-ring-'+tone+'" cx="50" cy="50" r="36" pathLength="100" stroke-dasharray="'+length+' '+(100-length)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 50 50)"/>';
 return '<article class="ms-native-metric ms-native-distribution"><svg viewBox="0 0 100 100" role="img" aria-label="Materials by source, by record count: Local '+local+', Import '+imported+', Unspecified '+unknown+'"><circle class="ms-native-ring-base" cx="50" cy="50" r="36"/>'+
  (total?arc('local',first,0)+arc('import',second,first):'')+'</svg><div><small>Materials by source</small>'+
  [['local','Local',local],['import','Import',imported],['unknown','Unspecified',unknown]].map(([tone,label,count])=>'<div class="ms-native-legend"><span class="ms-native-dot-'+tone+'" aria-hidden="true">●</span> '+label+': <b>'+fmt(count)+'</b></div>').join('')+
  '<small>Record count, not cost</small></div></article>';
}
function publicCell(record,key){
 const value=record.publicValues[key];
 if(value?.state!=='present')return {display:'—',sort:'',title:value?.state==='unsupported'?'Historical value requires reconciliation':value?.state==='unavailable'?'Field unavailable':'Not recorded'};
 return {display:value.value,sort:value.value,title:'Stored board value'};
}
// Account labels are presentation only; the persisted creator ID is never replaced.
const accountName=value=>typeof value==='string'&&value.trim()?value.trim():null;
function rowMarkup(record,overdue,canArchive,automatic=false,creatorId=null,creatorName=null,ordinaryOnly=false,canViewCommercial=!ordinaryOnly,canViewProcurement=!ordinaryOnly){
 return '<tr data-ms-item="'+escape(record.id)+'">'+(ordinaryOnly?nativeColumns.filter(([,,kind])=>kind==='identity'||kind==='public'):automatic?operationalColumns:nativeColumns).map(([key,,kind])=>{
  if(key==='name'){
   const readActions=(canViewCommercial?(automatic?'<span hidden data-ms-auto-commercial data-id="'+escape(record.id)+'"></span>':'<button type="button" class="ms-native-read" data-action="mrh-native-commercial" data-id="'+escape(record.id)+'" aria-label="Load commercial values for '+escape(record.name)+'">Load costs</button>'):'')+
    (canViewProcurement?'<button type="button" class="ms-native-read" data-action="mrh-native-procurement" data-id="'+escape(record.id)+'" data-material="'+escape(record.name)+'" aria-label="Open procurement for '+escape(record.name)+'">RFQ &amp; procurement</button>':'');
   return '<td data-ms-col="name" class="ms-native-item-cell" data-ms-sort="'+escape(record.name)+'">'+
    '<div class="ms-native-item-main"><span class="ms-native-item-marker" aria-hidden="true"></span><div class="ms-native-item-copy">'+
    '<button type="button" class="mrh-part-link" data-action="board-item-detail" data-id="'+escape(record.id)+'">'+escape(record.name)+'</button>'+
    '<small>Material record</small></div></div>'+
    '<div class="ms-native-item-actions">'+readActions+
    (canArchive?'<button type="button" class="ms-native-read" data-action="mrh-native-archive" data-id="'+escape(record.id)+'" aria-label="Archive material '+escape(record.name)+'">Archive</button>':'')+
    '</div><span class="ms-native-row-status" data-ms-row-status role="status"></span>'+
    (ordinaryOnly?'':'<small class="ms-native-row-status ms-native-pricing-state" data-ms-pricing-state>Pricing not loaded</small>')+
    (automatic||ordinaryOnly?'':'<small class="ms-native-row-status">Calculated selling (VAT-ex/unit): <span data-ms-derived="selling">—</span></small>')+'</td>';
  }
  if(key==='created')return '<td data-ms-col="created" class="ms-native-created-cell" data-ms-sort="'+escape(record.createdAt||'')+'">'+escape(date(record.createdAt))+'</td>';
  if(kind==='creator')return '<td data-ms-col="requestor" class="ms-native-requestor-cell"'+(creatorId&&!creatorName?' data-ms-requestor-id="'+escape(creatorId)+'"':'')+' title="Original item creator account name">'+escape(creatorName||(creatorId?'Account name unavailable':'—'))+'</td>';
  if(kind==='reference-rate')return '<td data-ms-col="'+key+'" data-ms-reference-rate="'+key+'" title="Current FOREX reference rate; saved rates remain in pricing history">—</td>';
  if(kind==='commercial')return '<td data-ms-col="'+key+'" data-ms-commercial="'+key+'" title="Stored material cost">—</td>';
  if(kind==='derived')return '<td data-ms-col="'+key+'" data-ms-derived="'+key+'" title="Saved authoritative pricing">—</td>';
  const value=publicCell(record,key);
  const body=key==='source'&&['Local','Import'].includes(value.display)?'<span class="mrh-source '+value.display.toLowerCase()+'">'+escape(value.display)+'</span>':escape(value.display);
  return '<td data-ms-col="'+key+'" data-ms-sort="'+escape(value.sort)+'" title="'+escape(value.title)+'">'+body+(key==='requiredDate'&&overdue?' <span class="mrh-overdue-label">Overdue</span>':'')+'</td>';
 }).join('')+'</tr>';
}// Match the established CRM lazy native-style delivery pattern. The entry
// document retains its single deterministic stylesheet; only this route adds
// the scoped reference styles, once per document.
export function ensureNativeMaterialSourcingStyles(doc){
 const href=new URL('./native-screen.css?v=cp-ms-crm-10a-soft-lines',import.meta.url).href;
 const existing=Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).find(link=>link.href===href);
 if(existing)return existing;
 const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);return link;
}
export function renderNativeMaterialSourcing(detail,filters={},now=new Date(),options={}){
 // The caller supplies the current signed workspace, never a URL or stored actor.
 let projection;
 try{projection=reconcileBoard(detail,{workspaceId:options.workspaceId});}
 catch{return '<section class="panel" role="alert">Material Sourcing board data is unavailable. Refresh the current workspace.</section>';}
 const ordinaryOnly=options.ordinaryOnly===true;
 const automatic=options.automatic===true;
 const features=options.featureCapabilities||{
  canViewMaterials:true,canOpenAddMaterial:true,canCreateMaterial:!ordinaryOnly&&options.canCreate===true,
  canImportMaterials:!ordinaryOnly&&options.canCreate===true,
  canBatchOperations:!ordinaryOnly&&options.canCreate===true,
  canArchiveRestore:!ordinaryOnly&&(options.canArchiveRestore??options.canCreate)===true,
  canViewCommercial:!ordinaryOnly,canViewProcurement:!ordinaryOnly,
  canViewSupplierReferences:!ordinaryOnly
 };
 const adding=options.view==='add'&&features.canOpenAddMaterial===true;
 options={...options,canCreate:features.canCreateMaterial===true,canArchiveRestore:features.canArchiveRestore===true};
 const archivedIds=new Set(projection.deferred.filter(row=>row.reason==='archived'&&row.groupId===MATERIAL_SOURCING_GROUP.id).map(row=>row.id));
 const archivedRows=detail.items.filter(row=>archivedIds.has(row.id));
 const all=materialTrackerRows(detail,{today:now}),shown=filterMaterialTrackerRows(all,filters);
 const byId=new Map(projection.records.map(record=>[record.id,record]));
 const creatorById=new Map(detail.items.map(item=>[item.id,item.created_by]));
 const accountNames=new Map((detail.members||[]).map(member=>[member.user_id,accountName(member.display_name)]));
 const records=shown.map(row=>({record:byId.get(row.id),overdue:row.overdue})).filter(x=>x.record);
 const local=all.filter(row=>row.source==='Local').length,imported=all.filter(row=>row.source==='Import').length,unknown=all.length-local-imported;
 const heading=projection.itemsComplete?'Total items':'Loaded items';
 const filterOptions=[['all','All sources'],['Local','Local'],['Import','Import'],['Unknown','Unspecified']];
 const metricFilter=source=>adding?null:{source,active:filters.source===source};
 const columns=ordinaryOnly?nativeColumns.filter(([,,kind])=>kind==='identity'||kind==='public'):automatic?operationalColumns:nativeColumns;
 const headings=columns.map(([key,label,kind])=>'<th scope="col" data-ms-col="'+key+'">'+
  (kind==='identity'||kind==='public'?'<button type="button" data-action="mrh-native-sort" data-column="'+key+'" aria-label="Sort by '+escape(label)+'">'+escape(label)+' <span aria-hidden="true">↕</span></button>':escape(label))+'</th>').join('');
 const tabActions='<div class="ms-native-tabs mrh-tracker-viewtabs" role="group" aria-label="Material actions">'+
  (adding?'<button type="button" data-action="mrh-show-items">All items</button><span class="mrh-active-view" aria-current="page">Add Material</span>':'<span class="mrh-active-view" aria-current="page">All items <span class="ms-native-view-count">'+fmt(all.length)+'</span></span>'+(features.canOpenAddMaterial?'<button type="button" data-action="mrh-add-view">+ Add Material</button>':''))+
  (features.canImportMaterials===true&&!adding?'<button type="button" data-action="mrh-native-import">Bulk Import</button>':'')+
  (features.canBatchOperations===true&&!adding?'<button type="button" data-action="mrh-native-batch">Batch operations</button>':'')+
  (features.role&&features.canViewMaterials===true&&!adding?'<button type="button" data-ms-request-view="mine" aria-pressed="false">My Requests</button><button type="button" data-ms-request-view="queue" aria-pressed="false">'+(features.role==='WAREHOUSE'?'Release Queue':'Request Queue')+'</button>':'')+
  (adding||!features.canViewSupplierReferences?'':'<button type="button" data-action="mrh-native-procurement-references" aria-expanded="false" aria-controls="ms-procurement-references">Supplier &amp; PO references</button>')+'</div>';
 const listContent=adding?
  '<div class="mrh-add-app ms-native-add"><div class="mrh-add-canvas">'+renderMaterialSourcingAddMaterial(detail,{canCreate:options.canCreate===true,showSetup:false})+'</div></div>':
  '<section class="ms-native-list-panel" aria-label="All items">'+
   '<div class="ms-native-list-header"><div><span class="ms-native-eyebrow">MATERIAL REGISTER</span><h3>All items</h3><p>'+(ordinaryOnly?'Review material details, sourcing information and delivery requirements.':'Review material details, sourcing information, commercial values and delivery requirements.')+'</p></div>'+
   '<div class="ms-native-list-summary"><strong>'+fmt(records.length)+'</strong><span>shown of '+fmt(all.length)+' items</span></div></div>'+
   tabActions+
   '<section class="ms-request-lifecycle" data-ms-request-lifecycle aria-label="Material requests" hidden></section>'+
   '<section class="ms-native-surface ms-procurement-workflow" aria-label="RFQ and procurement workflow" data-ms-procurement-workflow hidden></section>'+
   '<section id="ms-procurement-references" class="ms-native-surface" aria-label="Procurement references" data-ms-procurement-references hidden></section>'+
   '<div class="ms-native-surface ms-native-list-surface"><div class="mrh-tracker-controls ms-native-list-toolbar">'+
   '<label class="mrh-search-field"><span class="sr-only">Search materials</span><input type="search" id="mrh-tracker-search" placeholder="Search materials, part numbers, brands or RFQs…" maxlength="120" value="'+escape(filters.search||'')+'"></label>'+
   '<label class="mrh-source-filter"><span class="sr-only">Source Type</span><select id="mrh-tracker-source">'+filterOptions.map(([value,label])=>'<option value="'+value+'"'+((filters.source||'all')===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   '<label class="mrh-tracker-overdue"><input type="checkbox" id="mrh-tracker-overdue"'+(filters.overdue?' checked':'')+'> <span>Overdue only</span></label>'+
   '<button type="button" class="mrh-export-csv" data-action="mrh-export-csv" title="Export only loaded public fields">⇩ Export CSV</button>'+
   '<span class="mrh-loaded-count" role="status">'+records.length+' of '+all.length+' loaded</span></div>'+
   '<div class="ms-native-table-caption"><span class="ms-native-table-caption-title">MAIN GROUP <b>'+fmt(all.length)+'</b></span><small>'+(ordinaryOnly?'Scroll horizontally to view material columns':'Scroll horizontally to view all sourcing and commercial columns')+'</small></div>'+
   '<div class="ms-native-table-scroll mrh-tracker-table-scroll" role="region" aria-label="Horizontally scrollable materials table" tabindex="0"><table class="ms-native-table mrh-tracker-table"><thead><tr>'+headings+'</tr></thead><tbody>'+
   '<tr class="mrh-group-row"><th scope="rowgroup" colspan="'+columns.length+'"><span class="ms-native-group-label">◇ '+escape(projection.records[0]?.group||'Main group')+'</span><span class="mrh-group-count">'+fmt(all.length)+' materials</span></th></tr>'+
   (records.length?records.map(({record,overdue})=>rowMarkup(record,overdue,options.canArchiveRestore===true,automatic,creatorById.get(record.id),accountNames.get(creatorById.get(record.id)),ordinaryOnly,features.canViewCommercial===true,features.canViewProcurement===true)).join(''):'<tr><td class="ms-native-empty-state" colspan="'+columns.length+'"><strong>No matching materials</strong><span>Adjust the search or filters to see more records.</span></td></tr>')+
   '</tbody></table></div></div>'+
   '<details class="ms-native-surface ms-native-archived" aria-label="Archived materials"><summary><span>Archived materials ('+fmt(archivedRows.length)+(projection.itemsComplete?'':' loaded')+')</span><span class="ms-native-archived-count">View archive</span></summary>'+
   (archivedRows.length?'<ul>'+archivedRows.map(row=>'<li><span><strong>'+escape(row.title)+'</strong><small>Archived '+escape(date(row.archived_at))+'</small></span>'+(options.canArchiveRestore===true?'<button type="button" class="secondary" data-action="mrh-native-restore" data-id="'+escape(row.id)+'" aria-label="Restore material '+escape(row.title)+'">Restore</button>':'')+'</li>').join('')+'</ul>':'<p>No archived Main group materials in the loaded records.</p>')+'</details>'+
  '</section>';
 return '<section class="mrh-tracker ms-native-sourcing ms-native-sourcing--redesign'+(adding?' ms-native-sourcing--add':'')+'" aria-label="Material Sourcing application">'+
  '<header class="ms-native-header"><div class="ms-native-brand"><span class="ms-native-logo" aria-hidden="true">◈</span><div><span class="ms-native-eyebrow">PROCUREMENT WORKSPACE</span><h2>Material Sourcing</h2><p>Materials, supplier pricing and procurement tracking</p></div></div>'+
  '<div class="ms-native-header-actions">'+(adding?'':'<button type="button" class="secondary" data-action="refresh-board" aria-label="Refresh Material Sourcing">↻ Refresh</button>')+'</div></header>'+
  '<div class="ms-native-body"><details class="ms-native-metrics-panel" open><summary><span>Key metrics</span><small>Current sourcing overview</small></summary><div class="ms-native-metrics">'+
  card(heading,fmt(all.length),'◇')+
  (features.canViewCommercial?card('Total buying (PHP)','—','₱','Current complete pricing only',null,'buying'):'')+
  card('Local',fmt(local),'L','',metricFilter('Local'))+card('Import',fmt(imported),'◎','',metricFilter('Import'))+
  (features.canViewCommercial?
   card(automatic?'USD / PHP':'Captured USD rate','—','$',automatic?'FOREX board':'Provider reference',null,'usd')+
   card(automatic?'EUR / PHP':'Captured EUR rate','—','€',automatic?'FOREX board':'Provider reference',null,'eur'):'')+
  sourceDistribution(local,imported,unknown)+'</div></details>'+
  (features.canViewCommercial?'<div class="ms-native-rates"><span class="ms-native-rates-label">⇄ FOREX reference</span><small data-ms-fx-summary>Latest FOREX board rates have not loaded.</small></div>':'')+
  (adding||automatic||ordinaryOnly?'':'<section class="ms-native-surface" aria-label="Authoritative financial totals"><div class="ms-native-header-actions"><button type="button" class="secondary" data-action="mrh-native-pricing">Refresh pricing</button><span role="status" data-ms-pricing-status>Financial data not loaded.</span></div><p data-ms-coverage>Financial coverage not loaded.</p><div class="ms-native-metrics">'+card('Total shipping (PHP)','—','₱','',null,'shipping')+card('Total landed (PHP)','—','₱','',null,'landed')+card('Total selling (VAT-in)','—','₱','',null,'sellingVatIn')+'</div></section>')+
  (!projection.itemsComplete?'<p class="mrh-data-warning ms-native-warning" role="status">Partial board page: counts, filters and exports apply to loaded records only.</p>':'')+
  (projection.deferred.length?'<p class="mrh-data-warning ms-native-warning" role="status">Other-group or archived records are outside the current sourcing projection; their identities remain unchanged.</p>':'')+
  (projection.missingPublicFields.length?'<p class="mrh-data-warning ms-native-warning" role="status">Some sourcing fields are not available in this board projection.</p>':'')+
  (adding?tabActions:'')+
  listContent+
  '<p class="ms-native-note">'+(ordinaryOnly?'Ordinary material records. Commercial data and editing retain their existing independent access requirements.':automatic?'Totals reflect saved pricing. Stored USD/EUR rate columns show current Key Metrics FOREX references; the actual saved exchange rates remain in pricing history. Commercial values are not included in public CSV.':'Main group is preserved. Load costs reads only the selected item through the existing signed contract. Stored manual selling prices remain separate from calculated pricing. Refresh pricing for board-wide saved calculations. Bulk Import reviews CSV/XLSX rows before creating materials. Commercial values are not included in public CSV.')+'</p></div></section>';
}/** DOM-only sorting of loaded public fields; no write, storage, or commercial sorting. */
export function sortNativeMaterials(button){
 const table=button.closest('table.ms-native-table'),key=button.dataset.column;
 if(!table||!nativeColumns.some(([k,,kind])=>k===key&&(kind==='public'||kind==='identity')))return false;
 const head=button.closest('th'),asc=head.getAttribute('aria-sort')!=='ascending';
 for(const th of table.querySelectorAll('th[aria-sort]'))th.removeAttribute('aria-sort');
 head.setAttribute('aria-sort',asc?'ascending':'descending');
 const rows=[...table.querySelectorAll('tbody tr[data-ms-item]')],collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
 const val=row=>row.querySelector('[data-ms-col="'+key+'"]')?.dataset.msSort||'';
 rows.sort((a,b)=>{
  const x=val(a),y=val(b);
  if(!x||!y)return x? -1:y?1:0;
  const cmp=['quantity','leadWeeks'].includes(key)?Number(x)-Number(y):collator.compare(x,y);
  return asc?cmp:-cmp;
 });
 const tbody=table.tBodies[0];for(const row of rows)tbody.append(row);
 return true;
}
/** Explicit signed single-item request. Never cache or persist commercial values. */
export async function loadNativeCommercialRow(button,{api,auth,workspaceId,boardId,isCurrent}){
 const row=button.closest('tr[data-ms-item]'),itemId=button.dataset.id;
 if(!row||row.dataset.msItem!==itemId||(button.disabled&&!button.hasAttribute?.('data-ms-auto-commercial'))||!isCurrent())return false;
 const status=row.querySelector('[data-ms-row-status]');
 const current=()=>row.isConnected&&button.isConnected&&isCurrent();
 const clear=()=>{for(const cell of row.querySelectorAll('[data-ms-commercial]')){cell.textContent='—';cell.title='Stored material cost';}};
 clear();button.disabled=true;status.textContent='Loading…';
 try{
  const cells=await readProtectedSourcingItem({api,auth,workspaceId,boardId,itemId});
  if(!current())return false;
  for(const cell of row.querySelectorAll('[data-ms-commercial]')){
   const key=cell.dataset.msCommercial,value=cells[COMMERCIAL_FIELDS[key]]?.value;
   cell.textContent=value===undefined?'—':moneyKeys.has(key)?money(value):String(value);
   cell.title=value===undefined?'Not recorded':'Stored signed value; not a calculated total';
  }
  status.textContent=button.hasAttribute?.('data-ms-auto-commercial')?'':Object.keys(cells).length?'Stored values loaded':'Signed read verified; no stored commercial values.';
  button.textContent='Reload costs';return true;
 }catch{
  if(current()){clear();status.textContent=button.hasAttribute?.('data-ms-auto-commercial')?'Commercial values unavailable.':'Commercial values unavailable. Retry.';}
  return false;
 }finally{if(current())button.disabled=false;}
}

// The already-authorized MRH directory covers eligible creators not in the board shell.
// No additional request when all names were resolved during initial rendering.
export async function loadRequestorAccountNames(host,{api,workspaceId,isCurrent}){
 const cells=[...host.querySelectorAll('[data-ms-requestor-id]')];
 if(!cells.length||!host.isConnected||!isCurrent())return;
 try{
  const members=await api.rpc('material_request_hub_directory',{p_workspace_id:workspaceId});
  if(!host.isConnected||!isCurrent()||!Array.isArray(members))return;
  const names=new Map(members.map(member=>[member.id,member.name===member.email?null:accountName(member.name)]));
  for(const cell of cells){
   const name=names.get(cell.dataset.msRequestorId);
   if(name&&cell.isConnected)cell.textContent=name;
  }
 }catch{/* Keep the explicit unavailable label; commercial reads continue independently. */}
}

// Bounded concurrent signed reads; no durable cache or new permission.
export async function loadOperationalCommercial(host,scope){
 const rows=[...host.querySelectorAll('[data-ms-auto-commercial]')];
 let next=0;
 async function worker(){
  while(next<rows.length&&host.isConnected&&scope.isCurrent()){
   const row=rows[next++];await loadNativeCommercialRow(row,scope);
  }
 }
 await Promise.all([loadRequestorAccountNames(host,scope),...Array.from({length:Math.min(3,rows.length)},worker)]);
}
