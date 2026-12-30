import {formatLinkedExpenseValue,formatLinkedExpenseStatus} from './frt-po-expenses.js';
import {renderOrderIntakeDocumentTrace} from './order-intake-document-trace.js';
import {oiIcon} from './order-intake-icons.js';
import {orderPageSize} from './order-intake-search.js';
import {projectOrderIntakeRegistry} from './apps/OrderIntake/registry-model.js?v=cp-oi-list-page-01';
import {bulkToolbar,bulkResults} from './order-intake-bulk-ui.js';
import { orderIntakeHref,ORDER_INTAKE_NAV } from './order-intake-route.js';
import { ORDER_INTAKE_STATUSES } from './order-intake-native.js';
import { renderSalesDashboard } from './order-intake-dashboard.js';
import { lifecycleActions,lifecycleControls,renderOrderActivity } from './order-intake-lifecycle.js?v=cp-oi-saved-record-01';
import { nativeEditable } from './order-intake-editor.js';
import {historicalEditable} from './order-intake-historical-editor.js';
import { projectUnifiedOrders } from './order-intake-unified-read.js';
import {projectSalesIntelligence,financeSummary} from './order-intake-analytics.js';
import {displayMoney,displayDate} from './apps/OrderIntake/registry-display.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const show = value => esc(value === null || value === undefined || value === '' ? '—' : value);
const history = row => row.record_kind === 'legacy';
function money(value,currency){return esc(displayMoney(value,currency));}
const statusSlug = value => String(value||'unknown').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const statusPill = value => '<span class="oi-status-pill oi-status-'+statusSlug(value)+'"><i aria-hidden="true"></i>'+show(value)+'</span>';
const initials = value => {
 const words=String(value||'').trim().split(/\s+/).filter(Boolean);
 return words.length?words.slice(0,2).map(word=>word[0]).join('').toUpperCase():'—';
};
const person = value => {
 const name=value||'Unassigned';
 return '<span class="oi-person"><span class="oi-avatar" aria-hidden="true">'+esc(name==='Unassigned'?'—':initials(name))+'</span><span>'+show(name)+'</span></span>';
};
function formatDate(value){return esc(displayDate(value));}
const field = (label,name,content) => '<label class="oi-filter-field"><span>'+esc(label)+'</span>'+content+'</label>';
const options = (values,selected) => {
 const unique=[...new Set(values.map(value=>String(value??'').trim()).filter(Boolean))];
 if(selected&&!unique.includes(selected))unique.push(selected);
 return [''].concat(unique.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))).map(value=>
  '<option value="'+esc(value)+'"'+(String(value)===String(selected||'')?' selected':'')+'>'+esc(value||'All')+'</option>').join('');
};
const filterKeys=['year','q','status','from','to','company','industry','currency','manager','kind','minAmount','maxAmount','sort'];
const filterLabels={year:'Fiscal year',q:'Search',status:'Status',from:'Received from',to:'Received to',company:'Company',industry:'Industry',currency:'Currency',manager:'Account manager',kind:'Record type',minAmount:'Minimum amount',maxAmount:'Maximum amount',sort:'Sort'};
function activeFilterChips(route){
 const f=route.filters;
 const chips=filterKeys.filter(key=>f[key]).map(key=>'<span class="oi-filter-chip">'+esc(filterLabels[key])+': '+show(f[key])+'<a href="'+esc(orderIntakeHref(route.section,{...f,[key]:''}))+'" aria-label="Remove '+esc(filterLabels[key])+' filter">'+oiIcon('x',14)+'</a></span>').join('');
 return chips?'<div class="oi-active-filters"><span>Active filters</span>'+chips+'<a class="oi-clear-filters" href="'+esc(orderIntakeHref(route.section))+'">Clear all</a></div>':'';
}
function filterForm(rows,route){
 const f=route.filters;
 const values=key=>rows.map(row=>row[key]);
 const input=(label,name,type='search',placeholder='')=>field(label,name,'<input name="'+name+'" type="'+type+'" value="'+esc(f[name])+'" placeholder="'+esc(placeholder)+'">');
 const dateInput=(label,name)=>field(label,name,'<input name="'+name+'" type="date" value="'+esc(f[name])+'">');
 const select=(label,name,items)=>field(label,name,'<select name="'+name+'">'+options(items,f[name])+'</select>');
 const years=[...new Set(values('fiscal_year').filter(value=>value!=null).map(String))];
 const companies=values('company');
 const industries=values('industry');
 const managers=values('account_manager');
 const currencies=values('currency').concat(rows.some(row=>history(row)&&!row.currency)?['Unknown currency']:[]);
 const dashboard=route.section==='dashboard';
 // Historical values are filter options only, not valid lifecycle destinations.
 const selectedStatuses=String(f.status||'').split(',');
 const statuses=[...new Set([...ORDER_INTAKE_STATUSES,...values('status'),...selectedStatuses].filter(Boolean))];
 if(route.section==='search'){
  const group=(label,content,open=false)=>'<details class="oi-search-filter-group"'+(open?' open':'')+'><summary>'+oiIcon(({Search:'search',Status:'activity','Date Range':'clipboard-list',Amount:'wallet',Advanced:'sliders-horizontal'})[label],16)+label+'</summary><div>'+content+'</div></details>';
  const statusOptions='<div class="oi-status-options">'+statuses.map(status=>'<label><input type="checkbox" name="status" value="'+esc(status)+'"'+(selectedStatuses.includes(status)?' checked':'')+'> '+esc(status)+'</label>').join('')+'</div>';
  const sort=field('Sort','sort','<select name="sort">'+[['received-desc','Newest received'],['received-asc','Oldest received'],['po-asc','PO number'],['amount-desc','Amount (high to low)']].map(([value,label])=>'<option value="'+value+'"'+(f.sort===value?' selected':'')+'>'+label+'</option>').join('')+'</select>');
  return '<form id="oi-filter-form" class="oi-filter-form oi-search-filters"><header><strong>'+oiIcon('filter',16)+'Filters</strong><a class="oi-reset-filters" href="'+esc(orderIntakeHref(route.section))+'">Clear</a></header>'+
   group('Search',input('PO number or client','q','search','Search by PO number…'),true)+group('Status',statusOptions,true)+
   group('Date Range',dateInput('From','from')+dateInput('To','to'),true)+
   group('Amount',input('Minimum PO amount','minAmount','text','0.00')+input('Maximum PO amount','maxAmount','text','0.00')+'<p class="oi-filter-help">Amounts use their original currency.</p>',Boolean(f.minAmount||f.maxAmount))+
   group('Advanced',select('Fiscal year','year',years)+select('Company','company',companies)+select('Industry','industry',industries)+select('Currency','currency',currencies)+select('Account manager','manager',managers)+select('Record type','kind',['native','legacy'])+sort,Boolean(f.year||f.company||f.industry||f.currency||f.manager||f.kind||f.sort))+
   '<button type="submit" class="primary oi-apply-filters">'+oiIcon('filter')+'Apply Filters</button></form>'+activeFilterChips(route);
 }
 const workflow=route.section==='workflow';
 const quick=dashboard
  ? select('Fiscal year','year',years)+select('Company','company',companies)
  : input('Search','q','search','PO number, client or account manager')+
    select('Fiscal year','year',years)+
    (workflow?select('Company','company',companies)+select('Account manager','manager',managers):
     select('Status','status',statuses)+select('Company','company',companies));
 const advanced=dashboard?'':(
  '<details class="oi-more-filters"><summary>'+oiIcon('sliders-horizontal',16)+'More filters</summary><div class="oi-advanced-filter-grid">'+
  dateInput('Received from','from')+dateInput('Received to','to')+
  (workflow?select('Status','status',statuses):'')+
  select('Industry','industry',industries)+select('Currency','currency',currencies)+
  (workflow?'':select('Account manager','manager',managers))+
  select('Record type','kind',['native','legacy'])+
  input('Minimum PO amount','minAmount','text','0.00')+input('Maximum PO amount','maxAmount','text','0.00')+
  field('Sort','sort','<select name="sort">'+[
   ['received-desc','Newest received'],['received-asc','Oldest received'],['po-asc','PO number'],['amount-desc','Amount (high to low)']
  ].map(([value,label])=>'<option value="'+value+'"'+(f.sort===value?' selected':'')+'>'+label+'</option>').join('')+'</select>')+
  '<p class="oi-filter-help">Amounts are compared in each order’s original currency. No currency conversion is applied.</p></div></details>'
 );
 const quickKeys=dashboard?['year','company']:workflow?['q','year','company','manager']:['q','year','status','company'];
 const advancedKeys=dashboard?[]:['from','to','industry','currency','kind','minAmount','maxAmount','sort'].concat(workflow?['status']:['manager']);
 const hidden=filterKeys.filter(key=>!quickKeys.includes(key)&&!advancedKeys.includes(key)).map(key=>'<input type="hidden" name="'+key+'" value="'+esc(f[key])+'">').join('');
 return '<form id="oi-filter-form" class="oi-filter-form '+(dashboard?'oi-dashboard-filters':'')+'"><div class="oi-filter-main">'+quick+
  '<button type="submit" class="primary oi-apply-filters">'+oiIcon('filter')+'Apply</button><a class="oi-reset-filters" href="'+esc(orderIntakeHref(route.section))+'">Reset</a></div>'+
  advanced+hidden+'</form>'+activeFilterChips(route);
}
function rowActions(row,href,compact,disabled){
 const button=(action,label,icon)=>'<button type="button" data-action="oi-'+action+'" data-oi-action="'+action+'" data-oi-id="'+esc(row.id)+'" aria-label="'+esc(label+' '+row.po_number)+'" title="'+esc(label)+'"'+(disabled?' disabled':'')+'>'+oiIcon(icon,18,!compact)+(compact?'':esc(label))+'</button>';
 const actions=((nativeEditable(row)||historicalEditable(row))?button('row-edit','Edit','pencil'):'')+button('row-confirmation','Create Confirmation','file-text');
 const details='<a href="'+esc(href)+'" aria-label="View '+esc(row.po_number)+' details">'+(oiIcon('chevron-right',18,!compact)+(compact?'':'View details'))+'</a>';
 return compact?'<div class="oi-inline-actions">'+actions+details+'</div>':'<details class="board-card-actions oi-row-menu"><summary aria-label="Actions for '+esc(row.po_number)+'">'+oiIcon('ellipsis-vertical',18,true)+'</summary><div class="board-card-actions-list oi-row-menu-list">'+actions+details+'</div></details>';
}
function orderTable(rows,route,selection=null,disabled=false){
 if(!rows.length)return '<div class="oi-empty-state">'+oiIcon('search',26)+'<strong>No matching orders</strong><p>Try adjusting the search or filters.</p></div>';
 const compact=route.section==='search';
 const labels=compact?['PO number','Status','Amount','Company','Date received','Delivery date','Actions']:['PO number','Client name','Currency','Status','PO amount','Gross profit','Industry','Company','Account manager','Date received','Delivery date','Actions'];
 return '<div class="oi-table-scroll" tabindex="0" aria-label="Purchase orders"><table class="oi-orders-table'+(compact?' oi-search-table':'')+'"><thead><tr>'+
  (selection?'<th scope="col" class="oi-select-column">Select</th>':'')+labels.map(value=>'<th scope="col">'+value+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>{
   const href=orderIntakeHref(route.section,route.filters,row.id);
   const identity='<td class="oi-order-identity"><a href="'+esc(href)+'"><strong>'+show(row.po_number)+'</strong></a>'+(history(row)?'<span class="oi-history-tag">Historical</span>':'')+'</td>';
   const status='<td>'+statusPill(row.status)+'</td>',amount='<td class="oi-amount-cell"><strong>'+money(row.po_amount,row.currency)+'</strong></td>';
   const company='<td class="oi-company-cell">'+show(row.company)+'</td>',received='<td class="oi-date-cell">'+formatDate(row.date_received)+'</td>',delivery='<td class="oi-date-cell">'+formatDate(row.delivery_date)+'</td>';
   const columns=compact?identity+status+amount+company+received+delivery:identity+'<td class="oi-client-cell">'+show(row.client_name||row.historical_client_name)+'</td><td><span class="oi-currency-pill">'+show(row.currency)+'</span></td>'+status+amount+
    '<td class="oi-amount-cell oi-profit-cell">'+money(row.gross_profit,row.currency)+'</td><td>'+show(row.industry)+'</td>'+company+'<td>'+show(row.account_manager)+'</td>'+received+delivery;
   return '<tr class="'+(history(row)?'oi-historical-row':'')+'">'+
    (selection?'<td class="oi-select-column"><input type="checkbox" name="order-selection" data-oi-select="'+esc(row.id)+'" aria-label="Select '+esc(row.po_number)+'"'+(selection.has(row.id)?' checked':'')+(disabled?' disabled':'')+'></td>':'')+
    columns+'<td>'+rowActions(row,href,compact,disabled)+'</td></tr>';
  }).join('')+'</tbody></table></div>';
}
const workflowPhases=[
 {label:'Intake',statuses:['Working on it','Processed']},
 {label:'Procurement',statuses:['PO Issued to Supplier','PO Acknowledged']},
 {label:'Logistics',statuses:['Waiting for Delivery','In Transit','Customs Clearance','Delayed']},
 {label:'Receiving & delivery',statuses:['Arrived','Receiving Report','Delivered']},
 {label:'Completed',statuses:['Collected','Closed']},
 {label:'Cancelled',statuses:['Cancelled']}
];
function workflowValue(rows){
 const projection=projectSalesIntelligence(rows);
 return financeSummary(projection.finance,'amount',projection.unknownCurrency).map(value=>'<small>'+esc(value)+'</small>').join(' ');
}
function workflow(rows,route){
 const projected=projectUnifiedOrders(rows);
 const byStatus=new Map(projected.workflow.map(stage=>[stage.status,stage.orders]));
 const known=new Set(workflowPhases.flatMap(phase=>phase.statuses));
 const extra=projected.workflow.filter(stage=>!known.has(stage.status)).map(stage=>({label:stage.status,statuses:[stage.status]}));
 const phases=ORDER_INTAKE_STATUSES.map(status=>({label:status,statuses:[status]})).concat(extra);
 const active=rows.filter(row=>row.archived!==true&&known.has(row.status)&&!['Collected','Closed','Cancelled'].includes(row.status));
 const metric=(label,value,note,icon)=>'<article class="oi-metric-card"><div><span>'+label+'</span><span class="oi-metric-icon" aria-hidden="true">'+oiIcon(icon,20)+'</span></div><strong>'+value+'</strong><small>'+note+'</small></article>';
 const metrics='<div class="oi-metrics oi-workflow-metrics">'+metric('Total orders',rows.length,'Matching loaded orders','clipboard-list')+metric('Pipeline value',workflowValue(active),'Native and reported historical values; currencies separate','wallet')+metric('In transit',(byStatus.get('In Transit')||[]).length,'Current status','truck')+metric('Delayed',(byStatus.get('Delayed')||[]).length,'Current status','triangle-alert')+'</div>';
 return '<section class="oi-panel oi-workflow-panel"><header class="oi-section-heading"><div><h2>Order Workflow Pipeline</h2><p>Drag and drop orders between columns to update status</p></div><button type="button" class="secondary" data-oi-action="refresh">'+oiIcon('refresh-cw')+'Refresh</button></header>'+metrics+'<div class="oi-workflow-board" aria-label="Purchase order workflow">'+phases.map(phase=>{
  const orders=phase.statuses.flatMap(status=>byStatus.get(status)||[]);
  return '<section class="oi-workflow-stage"><header><h2>'+esc(phase.label)+'</h2><strong>'+orders.length+'</strong></header>'+
   (phase.statuses.map(status=>{
    const stageRows=byStatus.get(status)||[];
    return '<section class="oi-workflow-lane" data-oi-stage="'+esc(status)+'"><div class="oi-stage-finance"><span>PO value by basis and currency</span><strong>'+workflowValue(stageRows)+'</strong></div>'+
     (stageRows.map(row=>{
      const href=orderIntakeHref(route.section==='archived'?'archived':'all-orders',route.filters,row.id);
      return '<article class="oi-workflow-card"'+(lifecycleActions(row).status?' draggable="true" data-oi-drag="'+esc(row.id)+'"':'')+'>'+
       '<div class="oi-card-heading"><a href="'+esc(href)+'">'+show(row.po_number)+'</a><span class="oi-industry-chip">'+show(row.industry)+'</span></div>'+
       '<p>'+show(row.company)+'</p><div class="oi-card-finance"><span>Amount</span><strong>'+money(row.po_amount,row.currency)+'</strong><span>Profit</span><strong class="oi-profit-cell">'+money(row.gross_profit,row.currency)+'</strong></div><div class="oi-card-meta"><span>Due '+formatDate(row.delivery_date)+'</span><span>'+person(row.account_manager)+'</span></div>'+
       lifecycleControls(row,{card:true})+'</article>';
     }).join('')||'<div class="oi-empty-state oi-empty-lane"><span aria-hidden="true">'+oiIcon('plus',22)+'</span><strong>No orders</strong><p>Drag orders here</p></div>')+'</section>';
   }).join(''))+'</section>';
 }).join('')+'</div></section>';
}
function detailProgress(row){
 const steps=['Intake','Procurement','Logistics','Receiving','Completed'];
 const phaseIndex=workflowPhases.findIndex(phase=>phase.statuses.includes(row.status));
 if(row.status==='Cancelled')return '<p class="oi-cancelled-note">This purchase order is cancelled.</p>';
 if(phaseIndex<0)return '<p class="oi-cancelled-note">Workflow progress is unavailable for this status.</p>';
 const current=phaseIndex>=4?4:phaseIndex;
 return '<ol class="oi-progress">'+steps.map((step,index)=>'<li class="'+(index<current?'is-complete':index===current?'is-current':'')+'"><span>'+(index<current?oiIcon('check',14):index+1)+'</span><small>'+step+'</small></li>').join('')+'</ol>';
}
function detail(record,route){
 if(!route.recordId)return '';
 const closeHref=orderIntakeHref(route.section,route.filters);
 if(!record||record.busy)return '<div class="oi-drawer-backdrop" aria-hidden="true"></div><aside class="oi-drawer" role="dialog" aria-modal="true" aria-label="Purchase order details"><a id="oi-drawer-close" class="oi-drawer-close" href="'+esc(closeHref)+'" aria-label="Close details">'+oiIcon('x')+'</a><p role="status">'+oiIcon('refresh-cw')+'Loading order…</p></aside>';
 if(record?.error)return '<div class="oi-drawer-backdrop" aria-hidden="true"></div><aside class="oi-drawer" role="dialog" aria-modal="true" aria-label="Purchase order details"><a id="oi-drawer-close" class="oi-drawer-close" href="'+esc(closeHref)+'" aria-label="Close details">'+oiIcon('x')+'</a><p role="alert">'+esc(record.error)+'</p></aside>';
 const row=record?.row;
 if(!row)return '<div class="oi-drawer-backdrop" aria-hidden="true"></div><aside class="oi-drawer" role="dialog" aria-modal="true" aria-label="Purchase order details"><a id="oi-drawer-close" class="oi-drawer-close" href="'+esc(closeHref)+'" aria-label="Close details">'+oiIcon('x')+'</a><p>'+oiIcon('triangle-alert')+'Order unavailable.</p></aside>';
 const financials=[
  ['PO amount · VAT-inclusive',money(row.po_amount,row.currency),'primary'],
  ['VAT-exclusive',money(row.vat_exclusive_amount,row.currency),''],
  [history(row)?'Reported VAT':'VAT',money(row.vat_amount,row.currency),''],
  ...(Object.hasOwn(row,'vat_classification')?[['VAT treatment',show(row.vat_classification),'']]:[]),
  [record.supplementalPending||record.linkedExpenses||record.linkedExpensesError?'Original / recorded procurement expenses':'Procurement expenses',money(row.procurement_expenses,row.currency),''],
  ...(record.linkedExpenses||record.linkedExpensesError?[['Linked Fund Tracker expenses',esc(formatLinkedExpenseValue(record.linkedExpenses)),'primary oi-linked-financial','linked']]:[]),
  [history(row)?'Reported gross profit':'Gross profit',money(row.gross_profit,row.currency),'']
 ];
 const details=[
  ['Company',row.company],['Industry',row.industry],['Account manager',row.account_manager],
  ['Buyer in charge',row.buyer_in_charge],['End user in charge',row.end_user_in_charge],
  ['Fiscal year',row.fiscal_year],['PO date',formatDate(row.po_date)],
  ['Received',formatDate(row.date_received)],['Delivery',formatDate(row.delivery_date)]
 ];
 return '<div class="oi-drawer-backdrop" aria-hidden="true"></div><aside class="oi-drawer oi-detail-redesign" role="dialog" aria-modal="true" aria-label="Purchase order '+esc(row.po_number)+' details">'+
  '<header class="oi-drawer-header"><div><span class="oi-eyebrow">Purchase order · '+(history(row)?'Historical':'Native')+'</span><div class="oi-drawer-title"><h2>'+show(row.po_number)+'</h2>'+statusPill(row.status)+'</div><p>'+show(row.client_name||row.historical_client_name)+'</p></div><a id="oi-drawer-close" class="oi-drawer-close" href="'+esc(closeHref)+'" aria-label="Close details">'+oiIcon('x')+'</a></header>'+
  '<div class="oi-drawer-actions">'+((nativeEditable(row)||historicalEditable(row))?'<button type="button" id="oi-drawer-edit" class="secondary" data-oi-action="edit">'+oiIcon('pencil')+'Edit</button>':'')+
   '<button type="button" id="oi-drawer-confirmation" class="secondary" data-oi-action="confirmation">'+oiIcon('download')+'PO confirmation PDF</button>'+lifecycleControls(row,{drawer:true})+'</div>'+
  (history(row)?'<p class="oi-history-notice">Historical record. Original source values are retained separately from operational corrections; reported VAT, profit and currency may be unknown.</p>':'')+
  '<section class="oi-drawer-section"><header><h3>'+oiIcon('activity')+'Progress</h3><span>Current status: '+show(row.status)+'</span></header>'+detailProgress(row)+'</section>'+
  '<section class="oi-drawer-section"><h3>'+oiIcon('wallet')+'Financial overview</h3><div class="oi-detail-financials">'+financials.map(([label,value,kind,source])=>'<article class="'+kind+'"><small>'+esc(label)+'</small><strong'+(source==='linked'?' data-oi-linked-expense-value':'')+'>'+value+'</strong>'+(source==='linked'?'<small data-oi-linked-expense-status>'+esc(formatLinkedExpenseStatus(record.linkedExpenses,row.currency))+'</small>':'')+'</article>').join('')+'</div></section>'+
  '<section class="oi-drawer-section"><h3>'+oiIcon('clipboard-list')+'Order information</h3><dl class="oi-detail-grid">'+details.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+show(value)+'</dd></div>').join('')+'</dl>'+
   (row.notes?'<div class="oi-detail-notes"><small>Notes</small><p>'+show(row.notes)+'</p></div>':'')+
  '</section>'+
  (Number.isSafeInteger(row.revision)?'<section class="oi-drawer-section"><header><h3>'+oiIcon('bell')+'Notifications</h3></header><button type="button" id="oi-drawer-recipient" class="secondary" data-oi-action="recipient" data-oi-id="'+esc(row.id)+'">'+oiIcon('users')+'Notification recipient</button></section>':'')+
  (record.supplementalPending?
   '<section class="oi-drawer-section"><p role="status">Loading linked expenses, documents, and activity…</p></section>':
   renderOrderIntakeDocumentTrace(row,record.documents))+
  '<section class="oi-drawer-section oi-discussion"><h3>'+oiIcon('message-circle')+'Discussion &amp; activity</h3><div data-oi-discussion-host><p role="status">Preparing discussion…</p></div>'+
  (record.supplementalPending?'<p role="status">Loading recorded activity…</p>':renderOrderActivity(record.activity))+'</section></aside>';
}
export function renderOrderIntakeSavedRecord(route,record){
 return '<section class="oi-app" aria-label="Order Intake">'+detail(record,route)+'</section>';
}
const navItems=ORDER_INTAKE_NAV;
export function renderOrderIntake({route,snapshot,record=null,tableState=null,onRegistryModel=null}){
 const model=projectOrderIntakeRegistry({route,snapshot,tableState});
 const {rows,filtered,partial,isTable,page,ready,selected,visibleRows,dashboard}=model;
 const bridge=typeof onRegistryModel==='function'&&!partial&&(route.section==='dashboard'||isTable);
 const host=markup=>bridge?'<div data-oi-react-host>'+markup+'</div>':markup;
 let content='';
 try{
  if(route.section==='dashboard')content=host(renderSalesDashboard(filtered,{recentOrders:orderTable(visibleRows,route),complete:!partial,projection:dashboard,filters:route.filters}));
  else if(route.section==='workflow')content=workflow(filtered,route);
  else{
   const toolbar=tableState?bulkToolbar({selected:selected.size,total:page?.total??filtered.length,page:page?.page??0,pages:page?.pages??1,ready,busy:tableState.busy||Boolean(snapshot?.pageData&&snapshot.busy),archived:route.section==='archived'}):'';
   content='<section class="oi-orders-card"><div class="oi-orders-card-heading"><div><h2>'+(route.section==='archived'?'Archived orders':route.section==='search'?'Search Results':'All Orders')+'</h2><p>'+ (page&&route.section==='all-orders'?'Showing '+(page.total?page.page*orderPageSize(route.section)+1:0)+'–'+Math.min((page.page+1)*orderPageSize(route.section),page.total)+' of '+page.total+' orders':filtered.length+' matching records')+'</p></div><div class="oi-record-tabs"><a href="'+esc(orderIntakeHref('all-orders',route.filters))+'"'+(route.section!=='archived'?' aria-current="page"':'')+'>'+oiIcon('clipboard-list',16)+'Active</a><a href="'+esc(orderIntakeHref('archived',route.filters))+'"'+(route.section==='archived'?' aria-current="page"':'')+'>'+oiIcon('archive',16)+'Archived</a></div></div>'+toolbar+
    host(orderTable(visibleRows,route,selected,!ready))+
    '</section>';
  }
  if(bridge)onRegistryModel({route,model});
 }catch(error){content='<p role="alert">'+esc(error.message)+'</p>';}
 const sectionTitle=navItems.find(([section])=>section===route.section)?.[1]||'Dashboard';
 const nav=navItems.map(([section,label,icon])=>'<a href="'+esc(orderIntakeHref(section,route.filters))+'"'+((section===route.section)?' aria-current="page"':'')+'>'+oiIcon(icon)+label+'</a>').join('');
 const countMessage=snapshot?.pageData?
  (snapshot.busy?'Refreshing orders… ':'')+snapshot.pageData.total+' matching orders.':
  (snapshot?.busy?'Refreshing orders… ':'')+filtered.length+' matching of '+rows.length+' loaded orders. '+(partial?'Partial or unconfirmed results; totals cover loaded records only.':'All available pages loaded; refresh for current records.');
 return '<section class="oi-app" aria-label="Order Intake"><nav class="oi-tabs" aria-label="Order Intake views">'+nav+'</nav><header class="oi-header"><div class="oi-brand"><span class="oi-brand-icon" aria-hidden="true">'+oiIcon('zap',26)+'</span><div><h1>Order Intake</h1><p>Sales Operations Intelligence · '+esc(sectionTitle)+'</p></div></div><div class="oi-header-actions"><button class="secondary" type="button" data-oi-action="inbox">'+oiIcon('bell')+'Notifications</button><button class="secondary oi-refresh-button" type="button" data-oi-action="refresh"'+(snapshot?.busy?' disabled':'')+'>'+oiIcon('refresh-cw')+'<span>Refresh</span></button><button class="primary" type="button" data-oi-action="create" aria-label="New purchase order">'+oiIcon('plus')+'New PO</button></div></header>'+
  '<div class="oi-view-layout'+(route.section==='search'?' oi-search-layout':'')+'"><div class="oi-view-filters">'+filterForm(snapshot?.facets??rows,route)+'</div><div class="oi-view-content">'+
  '<p class="oi-count" role="status">'+esc(countMessage)+'</p>'+
  (snapshot?.error?'<p role="alert" class="oi-error">'+oiIcon('triangle-alert')+esc(snapshot.error)+'</p>':'')+
  (isTable&&tableState?bulkResults(tableState.results):'')+content+'</div></div>'+detail(record,route)+
  (snapshot?.hasMore&&!snapshot.busy&&!snapshot.error?'<button type="button" class="secondary oi-load-more" data-oi-action="more">'+oiIcon('chevrons-down')+'Load more orders</button>':'')+'</section>';
}

