/**
 * Native CRM list: existing board identity and signed per-item commercial reads.
 * No storage, separate login, demo data, pricing fallback or write transport.
 * The Add Material form and Details/Tasks/Activity drawer remain CRM-owned.
 */
import {materialIcon,materialNavigation,materialOverview} from './presentation.js';
import {COMMERCIAL_FIELDS} from './reconcile.js';
import {projectMaterialRegistry,nativeColumns,operationalColumns,publicCell,accountName,compareMaterialSortValues} from './registry-model.js';
export {nativeColumns,operationalColumns};
import {readProtectedSourcingItem,readProtectedSourcingItems,MATERIAL_COMMERCE_BATCH_LIMIT,MaterialCommerceBatchUnavailable} from '../../material-sourcing-application.js';
import {renderMaterialSourcingAddMaterial} from '../../material-sourcing-add-material.js?v=cp-ms-ui-redesign-02a';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat('en-PH').format(n);
const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?
 new Date(value).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'—';
const money=value=>typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat('en-PH',{minimumFractionDigits:2,maximumFractionDigits:8}).format(value):'—';
const moneyKeys=new Set(['legacySelling','buyingPrice','shipping','usd','eur']);
function card(label,value,icon,note='',sourceFilter=null,financialKey=null){
 const tag=sourceFilter?'button':'article';
 const attrs=sourceFilter?' type="button" data-action="mrh-native-source" data-source="'+escape(sourceFilter.source)+'" aria-pressed="'+sourceFilter.active+'"':'';
 return '<'+tag+' class="ms-native-metric"'+attrs+'><i aria-hidden="true">'+icon+'</i><div><small>'+escape(label)+'</small><strong'+(financialKey?' data-ms-financial-value="'+financialKey+'"':'')+'>'+escape(value)+'</strong>'+(note?'<small>'+escape(note)+'</small>':'')+'</div></'+tag+'>';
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
function rowMarkup(record,overdue,canArchive,automatic=false,creatorId=null,creatorName=null,ordinaryOnly=false,canViewCommercial=!ordinaryOnly,canViewProcurement=!ordinaryOnly){
 return '<tr data-ms-item="'+escape(record.id)+'">'+(ordinaryOnly?nativeColumns.filter(([,,kind])=>kind==='identity'||kind==='public'):automatic?operationalColumns:nativeColumns).map(([key,,kind])=>{
  if(key==='name'){
   const readActions=(canViewCommercial?(automatic?'<span hidden data-ms-auto-commercial data-id="'+escape(record.id)+'"></span>':'<button type="button" class="ms-native-read" data-action="mrh-native-commercial" data-id="'+escape(record.id)+'" aria-label="Load commercial values for '+escape(record.name)+'">Load costs</button>'):'')+
    (canViewProcurement?'<button type="button" class="ms-native-read" data-action="mrh-native-procurement" data-id="'+escape(record.id)+'" data-material="'+escape(record.name)+'" aria-label="Open procurement for '+escape(record.name)+'">RFQ &amp; procurement</button>':'');
   return '<td data-ms-col="name" class="ms-native-item-cell" data-ms-sort="'+escape(record.name)+'">'+
    '<div class="ms-native-item-main"><span class="ms-native-item-marker" aria-hidden="true"></span><div class="ms-native-item-copy">'+
    '<button type="button" class="mrh-part-link" data-action="board-item-detail" data-id="'+escape(record.id)+'">'+escape(record.name)+'</button>'+
    '</div></div>'+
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
 const href=new URL('./native-screen.css?v=cp-ms-mobile-register-01',import.meta.url).href;
 const existing=Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).find(link=>link.href===href);
 if(existing)return existing;
 const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);return link;
}
export function renderNativeMaterialSourcing(detail,filters={},now=new Date(),options={}){
 // The caller supplies the current signed workspace, never a URL or stored actor.
 const model=projectMaterialRegistry(detail,filters,now,options);
 if(!model)return '<section class="panel" role="alert">Material Sourcing board data is unavailable. Refresh the current workspace.</section>';
 options.onRegistryModel?.(model);
 const {projection,ordinaryOnly,automatic,features,adding,archivedRows,all,records,
  local,imported,unknown,heading,filterOptions,columns}=model;
 options={...options,canCreate:features.canCreateMaterial===true,canArchiveRestore:features.canArchiveRestore===true};
 const metricFilter=source=>adding?null:{source,active:filters.source===source};
 const headings=columns.map(([key,label,kind])=>'<th scope="col" data-ms-col="'+key+'">'+
  (kind==='identity'||kind==='public'?'<button type="button" data-action="mrh-native-sort" data-column="'+key+'" aria-label="Sort by '+escape(label)+'">'+escape(label)+' '+materialIcon('chevrons-down')+'</button>':escape(label))+'</th>').join('');
 const {views,tools}=materialNavigation({features,adding,count:fmt(all.length)});
 const controls=items=>items.map(({label,icon,badge,current,primary,attributes={}})=>{
  const body=materialIcon(icon)+'<span>'+escape(label)+'</span>'+
   (badge===undefined?'':'<span class="ms-native-view-count">'+escape(badge)+'</span>');
  if(current)return '<span class="mrh-active-view" aria-current="page">'+body+'</span>';
  const attrs=Object.entries(attributes).map(([key,value])=>' '+key+'="'+escape(value)+'"').join('');
  return '<button type="button"'+(primary?' class="ms-ui-primary"':'')+attrs+'>'+body+'</button>';
 }).join('');
 const overview=materialOverview(model);
 const tabActions='<div class="ms-native-tabs mrh-tracker-viewtabs" role="group" aria-label="Material actions">'+
  '<div class="ms-ui-view-group" role="group" aria-label="Material views">'+controls(views)+'</div>'+
  (tools.length?'<div class="ms-ui-tool-group" role="group" aria-label="Register tools">'+controls(tools)+'</div>':'')+'</div>';
 const listContent=adding?
  '<div class="mrh-add-app ms-native-add"><div class="mrh-add-canvas">'+renderMaterialSourcingAddMaterial(detail,{canCreate:options.canCreate===true,requestorMode:features.canCreateRegisterAsRequestor===true,showSetup:false})+'</div></div>':
  '<section class="ms-native-list-panel" aria-label="All items">'+
   '<div class="ms-native-list-header"><div><h3>Material register</h3><p>'+(ordinaryOnly?'Search and filter material specifications and delivery requirements.':'Search material specifications, commercial values and delivery requirements.')+'</p></div></div>'+
   '<section class="ms-native-surface ms-procurement-workflow" aria-label="RFQ and procurement workflow" data-ms-procurement-workflow hidden></section>'+
   '<div class="ms-native-surface ms-native-list-surface"><div class="mrh-tracker-controls ms-native-list-toolbar">'+
   '<label class="mrh-search-field"><span class="sr-only">Search materials</span>'+materialIcon('search')+'<input type="search" id="mrh-tracker-search" placeholder="Search materials, part numbers, brands or RFQs…" maxlength="120" value="'+escape(filters.search||'')+'"></label>'+
   '<label class="mrh-source-filter"><span class="sr-only">Source Type</span><select id="mrh-tracker-source">'+filterOptions.map(([value,label])=>'<option value="'+value+'"'+((filters.source||'all')===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
   '<label class="mrh-tracker-overdue"><input type="checkbox" id="mrh-tracker-overdue"'+(filters.overdue?' checked':'')+'> <span>Overdue only</span></label>'+
   '<button type="button" class="mrh-export-csv" data-action="mrh-export-csv" title="Export only loaded public fields">'+materialIcon('download')+' Export CSV</button>'+
   '<span class="mrh-loaded-count" role="status">'+records.length+' of '+all.length+' loaded</span></div>'+
   '<div class="ms-native-table-caption"><span class="ms-native-table-caption-title">Main group</span><small>'+(ordinaryOnly?'Scroll for more columns':'Scroll for sourcing and cost columns')+'</small>'+
   '<label class="ms-native-table-mode"><input class="ms-native-full-table" type="checkbox"'+(model.fullTable?' checked':'')+'> Show all columns</label></div>'+
   '<div class="ms-native-table-scroll mrh-tracker-table-scroll" role="region" aria-label="Horizontally scrollable materials table" tabindex="0"><table class="ms-native-table mrh-tracker-table"><thead><tr>'+headings+'</tr></thead><tbody aria-label="'+escape(projection.records[0]?.group||'Main group')+'">'+
   (records.length?records.map(({record,overdue,creatorId,creatorName})=>rowMarkup(record,overdue,options.canArchiveRestore===true,automatic,creatorId,creatorName,ordinaryOnly,features.canViewCommercial===true,features.canViewProcurement===true)).join(''):'<tr><td class="ms-native-empty-state" colspan="'+columns.length+'"><strong>No matching materials</strong><span>Adjust the search or filters to see more records.</span></td></tr>')+
   '</tbody></table></div></div>'+
   '<details class="ms-native-surface ms-native-archived" aria-label="Archived materials"><summary><span>Archived materials ('+fmt(archivedRows.length)+(projection.itemsComplete?'':' loaded')+')</span><span class="ms-native-archived-count">View archive</span></summary>'+
   (archivedRows.length?'<ul>'+archivedRows.map(row=>'<li><span><strong>'+escape(row.title)+'</strong><small>Archived '+escape(date(row.archived_at))+'</small></span>'+(options.canArchiveRestore===true?'<button type="button" class="secondary" data-action="mrh-native-restore" data-id="'+escape(row.id)+'" aria-label="Restore material '+escape(row.title)+'">Restore</button>':'')+'</li>').join('')+'</ul>':'<p>No archived Main group materials in the loaded records.</p>')+'</details>'+
  '</section>';
 return '<section class="mrh-tracker ms-native-sourcing ms-native-sourcing--redesign'+(adding?' ms-native-sourcing--add':'')+'" data-ms-full-table="'+model.fullTable+'" aria-label="Material Sourcing application">'+
  '<header class="ms-native-header"><div class="ms-native-brand"><span class="ms-native-logo">'+materialIcon('clipboard-list')+'</span><div><span class="ms-native-eyebrow">Procurement workspace</span><h2>Material Sourcing</h2><p>Manage your material register, requests, and supplier references.</p></div></div>'+
  '<div class="ms-native-header-actions">'+(adding?'':'<button type="button" class="secondary" data-action="refresh-board" aria-label="Refresh Material Sourcing">'+materialIcon('refresh-cw')+' Refresh</button>')+'</div></header>'+
  '<div class="ms-native-body">'+tabActions+(adding?'':
   '<section class="ms-request-lifecycle" data-ms-request-lifecycle aria-label="Material requests" hidden></section>'+
   '<section id="ms-procurement-references" class="ms-native-surface" aria-label="Procurement references" data-ms-procurement-references hidden></section>')+'<details class="ms-native-metrics-panel"'+(model.overviewOpen?' open':'')+'><summary>'+
  '<span class="ms-ui-overview-title">'+materialIcon('chart-no-axes-column')+'<strong>'+overview.title+'</strong></span>'+
  '<span class="ms-ui-overview-counts"><span><b>'+fmt(overview.total)+'</b> '+overview.headline.toLowerCase()+'</span>'+
  '<span><b>'+fmt(overview.local)+'</b> local</span><span><b>'+fmt(overview.imported)+'</b> import</span></span>'+
  '<span class="ms-ui-overview-chevron">'+materialIcon('chevron-right')+'</span></summary><div class="ms-ui-overview-content"><div class="ms-native-metrics">'+
  card(heading,fmt(all.length),materialIcon('clipboard-list'))+
  (features.canViewCommercial?card('Total buying (PHP)','—','₱','Current complete pricing only',null,'buying'):'')+
  card('Local',fmt(local),materialIcon('map-pin'),'',metricFilter('Local'))+card('Import',fmt(imported),materialIcon('truck'),'',metricFilter('Import'))+
  (features.canViewCommercial?
   card(automatic?'USD / PHP':'Captured USD rate','—','$',automatic?'FOREX board':'Provider reference',null,'usd')+
   card(automatic?'EUR / PHP':'Captured EUR rate','—','€',automatic?'FOREX board':'Provider reference',null,'eur'):'')+
  sourceDistribution(local,imported,unknown)+'</div>'+
  (features.canViewCommercial?'<div class="ms-native-rates"><span class="ms-native-rates-label">'+materialIcon('activity')+' FOREX reference</span><small data-ms-fx-summary>Latest FOREX board rates have not loaded.</small></div>':'')+
  (adding||automatic||ordinaryOnly?'':'<section class="ms-native-surface ms-ui-financial-summary" aria-label="Authoritative financial totals"><div class="ms-native-header-actions"><button type="button" class="secondary" data-action="mrh-native-pricing">Refresh pricing</button><span role="status" data-ms-pricing-status>Financial data not loaded.</span></div><p data-ms-coverage>Financial coverage not loaded.</p><div class="ms-native-metrics">'+card('Total shipping (PHP)','—','₱','',null,'shipping')+card('Total landed (PHP)','—','₱','',null,'landed')+card('Total selling (VAT-in)','—','₱','',null,'sellingVatIn')+'</div></section>')+
  '</div></details>'+
  (!projection.itemsComplete?'<p class="mrh-data-warning ms-native-warning" role="status">Partial board page: counts, filters and exports apply to loaded records only.</p>':'')+
  (projection.deferred.length?'<p class="mrh-data-warning ms-native-warning" role="status">Other-group or archived records are outside the current sourcing projection; their identities remain unchanged.</p>':'')+
  (projection.missingPublicFields.length?'<p class="mrh-data-warning ms-native-warning" role="status">Some sourcing fields are not available in this board projection.</p>':'')+
  listContent+
  '<p class="ms-native-note">'+(ordinaryOnly?'Ordinary material records. Commercial data and editing retain their existing independent access requirements.':automatic?'Totals reflect saved pricing. Stored USD/EUR rate columns show current Key Metrics FOREX references; the actual saved exchange rates remain in pricing history. Commercial values are not included in public CSV.':'Main group is preserved. Load costs reads only the selected item through the existing signed contract. Stored manual selling prices remain separate from calculated pricing. Refresh pricing for board-wide saved calculations. Bulk Import reviews CSV/XLSX rows before creating materials. Commercial values are not included in public CSV.')+'</p></div></section>';
}/** DOM-only sorting of loaded public fields; no write, storage, or commercial sorting. */
export function sortNativeMaterials(button){
 const table=button.closest('table.ms-native-table'),key=button.dataset.column;
 if(!table||!nativeColumns.some(([k,,kind])=>k===key&&(kind==='public'||kind==='identity')))return false;
 // React owns row ordering in its mounted table; legacy tables retain their DOM sort.
 if(table.hasAttribute?.('data-ms-react-table')){
  const EventType=table.ownerDocument.defaultView.CustomEvent;
  return !table.dispatchEvent(new EventType('ms-registry-sort',{detail:{key},cancelable:true}));
 }
 const head=button.closest('th'),asc=head.getAttribute('aria-sort')!=='ascending';
 for(const th of table.querySelectorAll('th[aria-sort]'))th.removeAttribute('aria-sort');
 head.setAttribute('aria-sort',asc?'ascending':'descending');
 const rows=[...table.querySelectorAll('tbody tr[data-ms-item]')],collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
 const val=row=>row.querySelector('[data-ms-col="'+key+'"]')?.dataset.msSort||'';
 rows.sort((a,b)=>{
  const x=val(a),y=val(b);
  return compareMaterialSortValues(key,x,y,asc,collator);
 });
 const tbody=table.tBodies[0];for(const row of rows)tbody.append(row);
 return true;
}
function beginCommercialRow(button,isCurrent){
 const row=button.closest('tr[data-ms-item]'),itemId=button.dataset.id;
 if(!row||row.dataset.msItem!==itemId||(button.disabled&&!button.hasAttribute?.('data-ms-auto-commercial'))||!isCurrent())return null;
 const status=row.querySelector('[data-ms-row-status]');
 const current=()=>row.isConnected&&button.isConnected&&row.dataset.msItem===itemId&&button.dataset.id===itemId&&isCurrent();
 const clear=()=>{for(const cell of row.querySelectorAll('[data-ms-commercial]')){cell.textContent='—';cell.title='Stored material cost';}};
 const automatic=button.hasAttribute?.('data-ms-auto-commercial');
 clear();button.disabled=true;status.textContent='Loading…';
 return {
  itemId,
  paint(cells){
   if(!current())return false;
   if(cells===null){this.fail();return false;}
   for(const cell of row.querySelectorAll('[data-ms-commercial]')){
    const key=cell.dataset.msCommercial,value=cells[COMMERCIAL_FIELDS[key]]?.value;
    cell.textContent=value===undefined?'—':moneyKeys.has(key)?money(value):String(value);
    cell.title=value===undefined?'Not recorded':'Stored signed value; not a calculated total';
   }
   status.textContent=automatic?'':Object.keys(cells).length?'Stored values loaded':'Signed read verified; no stored commercial values.';
   button.textContent='Reload costs';return true;
  },
  fail(){if(current()){clear();status.textContent=automatic?'Commercial values unavailable.':'Commercial values unavailable. Retry.';}},
  finish(){if(current())button.disabled=false;}
 };
}
/** Explicit signed single-item request. Never cache or persist commercial values. */
export async function loadNativeCommercialRow(button,{api,auth,workspaceId,boardId,isCurrent}){
 const pending=beginCommercialRow(button,isCurrent);
 if(!pending)return false;
 try{return pending.paint(await readProtectedSourcingItem({api,auth,workspaceId,boardId,itemId:pending.itemId}));}
 catch{pending.fail();return false;}
 finally{pending.finish();}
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

// Compatibility with a pre-migration/rolled back server only. Keep the same
// explicit signed single-item reads and three-worker bound, never reuse after
// stale access, a generic service error or an invalid batch.
async function loadCommercialWithoutBatch(rows,host,scope){
 const actor=scope.auth.userId,token=scope.auth.accessToken;
 const current=()=>host.isConnected&&scope.isCurrent()&&scope.auth.isSignedIn&&
  scope.auth.userId===actor&&scope.auth.accessToken===token;
 let next=0;
 async function worker(){
  while(next<rows.length&&current()){
   await loadNativeCommercialRow(rows[next++],{...scope,isCurrent:current});
  }
 }
 await Promise.all(Array.from({length:Math.min(3,rows.length)},worker));
}

// One signed projection per bounded page, without caching commercial values.
export async function loadOperationalCommercial(host,scope){
 const rows=[...host.querySelectorAll('[data-ms-auto-commercial]')];
 async function loadCommercial(){
  for(let offset=0;offset<rows.length&&host.isConnected&&scope.isCurrent();offset+=MATERIAL_COMMERCE_BATCH_LIMIT){
   const pending=rows.slice(offset,offset+MATERIAL_COMMERCE_BATCH_LIMIT)
    .map(button=>beginCommercialRow(button,scope.isCurrent)).filter(Boolean);
   if(!pending.length)continue;
   let unavailable=false;
   try{
    const itemIds=[...new Set(pending.map(row=>row.itemId.toLowerCase()))];
    const cells=await readProtectedSourcingItems({...scope,itemIds});
    for(const row of pending)row.paint(cells.get(row.itemId.toLowerCase())??null);
   }catch(error){
    unavailable=error instanceof MaterialCommerceBatchUnavailable&&error.matches(scope.auth)&&scope.isCurrent();
    if(!unavailable)for(const row of pending)row.fail();
   }finally{for(const row of pending)row.finish();}
   if(unavailable){
    await loadCommercialWithoutBatch(rows.slice(offset),host,scope);
    return;
   }
  }
 }
 await Promise.all([loadRequestorAccountNames(host,scope),loadCommercial()]);
}
