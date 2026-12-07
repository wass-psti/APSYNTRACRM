import {createElement as h} from 'react';
import {statusTone,friendlyStatus} from '../../registry-model.js';

const count=value=>Number.isSafeInteger(value)&&value>=0?String(value):'—';
const button=(label,props={})=>h('button',{type:'button',...props},label);
const editRoles=new Set(['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER']);

function RegistryFilters({model,searchQuery}){
 const {filter,filingFilter,from,to,allowedGroups,uniqueStatusOptions}=model;
 return h('form',{className:'frt-ref-filters','data-frt-search-form':''},
  h('label',{htmlFor:'frt-request-search'},'Search'),
  h('input',{id:'frt-request-search',name:'search',type:'search',maxLength:120,defaultValue:searchQuery,placeholder:'Request or voucher'}),
  h('label',{htmlFor:'frt-status-filter'},'Status'),
  h('select',{id:'frt-status-filter',name:'status','aria-label':'Filter FRT requests by status',defaultValue:filter},
   uniqueStatusOptions.map(([value,label])=>h('option',{key:value,value},label==='all'||allowedGroups.includes(value)?label:friendlyStatus(label)))),
  h('label',{htmlFor:'frt-filing-filter'},'Filing'),
  h('select',{id:'frt-filing-filter',name:'filing',defaultValue:filingFilter},
   [['all','All filing states'],['FILED','Filed'],['NOT_FILED','Not Filed']].map(([value,label])=>h('option',{key:value,value},label))),
  h('label',{htmlFor:'frt-date-from'},'Needed from'),h('input',{id:'frt-date-from',name:'from',type:'date',defaultValue:from}),
  h('label',{htmlFor:'frt-date-to'},'Needed to'),h('input',{id:'frt-date-to',name:'to',type:'date',defaultValue:to}),
  button('Apply filters',{className:'frt-ref-action is-primary',type:'submit'}),
  button('Clear',{className:'frt-ref-action','data-action':'frt-finance-filter-reset'}),
  h('span',null,'Only the existing signed request projection is searchable. Amounts and requester identities remain outside this projection.'));
}

function RequestActions({row,role,detailBusy,foreign}){
 const id=row.requestId||'',hasId=typeof row.requestId==='string';
 const action=(label,name,props={})=>button(label,{'data-action':name,'data-request-id':id,...props});
 if(foreign)return action('Open in '+row.companyCode,'frt-finance-detail',{className:'frt-ref-action',disabled:detailBusy});
 const editable=hasId&&editRoles.has(role);
 return h('div',{className:'frt-ref-row-actions'},
  hasId?action('▣','frt-ui-dialog',{title:'Discussion','aria-label':'Discussion for '+row.title,'data-frt-section':'discussion'}):null,
  hasId?action('▤','frt-finance-detail',{title:'View request details','aria-label':'View '+row.title+' details',disabled:detailBusy}):null,
  editable?action('◷','frt-date-edit',{title:'Edit date'}):null,
  editable?action('✎','frt-payee-correct',{title:'Correct payee before approval',disabled:row.status!=='PENDING_APPROVAL'}):null,
  editable?action('♙','frt-person-edit',{title:'Assign person'}):null,
  h('details',{className:'frt-ref-more'},h('summary',{'aria-label':'Request actions'},'⋮'),
   h('div',{className:'frt-ref-more-menu'},hasId?action('View Details','frt-finance-detail'):null,
    button('Repeat This Request',{disabled:true,title:'Requires a verified repeat-request contract'}),
    button('Edit Request',{disabled:true,title:'Requires a verified edit-request contract'}),
    button('Delete Request',{disabled:true,title:'Financial records cannot be deleted using an unverified contract'}))));
}

function RegistryRow({row,result,model,detailBusy}){
 const foreign=model.unified&&row.companyCode!==result.companyCode;
 const filed=row.filingStatus==='FILED',filingLabel=filed?'✓ Filed':'Not Filed';
 return h('tr',{'data-frt-react-request':row.requestId||'','data-frt-origin-company':row.companyCode||result.companyCode},
  h('td',{className:'frt-ref-request-name'},button(row.title,{className:'frt-ref-request-open','data-action':'frt-finance-detail','data-request-id':row.requestId||'',disabled:detailBusy})),
  model.unified?h('td',{title:row.companyName||''},row.companyCode):null,
  h('td',{className:'frt-ref-private'},'—'),h('td',{className:'frt-ref-voucher'},row.voucher),
  h('td',null,h('span',{className:'frt-ref-status is-'+statusTone(row.status)},friendlyStatus(row.status))),
  h('td',null,'—'),h('td',null,foreign?filingLabel:button(filingLabel,{
   className:'frt-ref-filing '+(filed?'is-filed':'is-unfiled'),'data-action':'frt-filing-toggle','data-request-id':row.requestId||'',title:'Click to update filing status'})),
  h('td',null,row.dateNeeded),h('td',{className:'frt-ref-private'},'—'),
  h('td',null,h(RequestActions,{row,role:result.role,detailBusy,foreign})));
}

export function FundTrackerRegistry({result,model,searchQuery,detailBusy}){
 const {summary,unified,registerAvailable,rows,filteredRows,shown,currentPage,pageSize,pageCount}=model;
 const subtitle=unified?(registerAvailable?'All sister companies · '+filteredRows.length+' match the current filters · '+rows.length+' requests loaded':
  'All-company register unavailable — refresh to retry'):count(summary.total_requests)+' requests in '+result.companyCode+' · '+filteredRows.length+' match the current filters · '+rows.length+' recent requests loaded';
 const columns=['Request Name',...(unified?['Company']:[]),'Amount','Voucher','Status','Liquidation','BPI BizLink','Date','Requestor','Actions'];
 const empty=unified?(registerAvailable?'No requests found across sister companies for the current filters.':'All-company request retrieval is unavailable. Refresh to retry.'):'No requests found for the current company and filters.';
 return h('section',{className:'frt-ref-table-card','data-frt-react-registry':''},
  h('header',{className:'frt-ref-table-heading'},h('div',null,h('h3',null,'Fund Requests'),h('small',null,subtitle)),h('span',{className:'frt-ref-role'},result.role)),
  registerAvailable&&result.register.limitedCompanies.length?h('p',{className:'frt-lifecycle-note',role:'status'},
   'Reached the '+count(result.register.visibleLimitPerCompany)+'-request retrieval limit for '+result.register.limitedCompanies.join(', ')+'. Additional requests may exist; refine the search.'):null,
  h(RegistryFilters,{model,searchQuery}),
  h('div',{className:'frt-ref-table-scroll'},h('table',{className:'frt-ref-table','data-frt-react-table':''},
   h('thead',null,h('tr',null,columns.map(column=>h('th',{key:column},column)))),
   h('tbody',null,shown.length?shown.map(row=>h(RegistryRow,{key:(row.companyCode||result.companyCode)+':'+row.requestId,row,result,model,detailBusy})):
    h('tr',null,h('td',{colSpan:columns.length,className:'frt-ref-empty'},empty))))),
  h('footer',{className:'frt-ref-table-footer'},
   h('div',null,'Showing '+(filteredRows.length?currentPage*pageSize+1:0)+'–'+Math.min((currentPage+1)*pageSize,filteredRows.length)+' of '+filteredRows.length+' matching requests. '+
    (unified?'Open a request in its originating company to use existing row actions. ':'')+
    'Request actions, comments and audit history use existing signed backend contracts. General request-file attachment upload remains a separate workflow.'),
   h('nav',{className:'frt-ref-pagination','aria-label':'Fund request pages'},
    button('Previous',{className:'frt-ref-action','data-action':'frt-finance-page','data-page':Math.max(0,currentPage-1),disabled:currentPage===0}),
    h('span',null,'Page '+(currentPage+1)+' of '+pageCount),
    button('Next',{className:'frt-ref-action','data-action':'frt-finance-page','data-page':Math.min(pageCount-1,currentPage+1),disabled:currentPage>=pageCount-1}))));
}
