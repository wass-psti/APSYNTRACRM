import {createElement as h} from 'react';
import {Button} from '../../../../react/ui/Button.tsx';
import {AppIcon} from '../../../../react/ui/AppIcon.tsx';
import {statusTone,friendlyStatus,registryStatusLabel,registryStatusTone,frtReferenceActions,frtReferenceAttachmentActions} from '../../registry-model.js?v=cp-frt-attachments-01a-20261215';
import {lucideNodes} from '../../../../lucide-icons.js';
import {frtRoleDisplayLabel} from '../../../../frt-role-choices.js';

const count=value=>Number.isSafeInteger(value)&&value>=0?String(value):'—';
const button=(label,props={})=>h('button',{type:'button',...props},label);
const actionIcon=(name,ellipsis=false)=>h('svg',{
 className:'aps-action-icon frt-reference-icon'+(ellipsis?' aps-ellipsis-icon':''),
 viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor',
 strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,focusable:false
},lucideNodes(name).map(([tag,attributes],index)=>h(tag,{key:index,...attributes})));

function RegistryFilters({model,searchQuery}){
 const {filter,filingFilter,from,to,allowedGroups,uniqueStatusOptions}=model;
 const field=(id,label,control)=>h('div',{className:'frt-ui-field',key:id},h('label',{htmlFor:id},label),control);
 const options=entries=>entries.map(([value,label])=>h('option',{key:value,value},label));
 return h('form',{className:'frt-ref-filters frt-ui-filters','data-frt-search-form':''},
  field('frt-request-search','Search',h('input',{id:'frt-request-search',name:'search',type:'search',maxLength:120,defaultValue:searchQuery,placeholder:'Request or voucher'})),
  field('frt-status-filter','Status',h('select',{id:'frt-status-filter',name:'status','aria-label':'Filter FRT requests by status',defaultValue:filter},
   options(uniqueStatusOptions.map(([value,label])=>[value,label==='all'||allowedGroups.includes(value)||value!==value.toUpperCase()?label:friendlyStatus(label)])))),
  field('frt-filing-filter','Filing',h('select',{id:'frt-filing-filter',name:'filing',defaultValue:filingFilter},
   options([['all','All filing states'],['FILED','Filed'],['NOT_FILED','Not Filed']]))),
  field('frt-date-from','Needed from',h('input',{id:'frt-date-from',name:'from',type:'date',defaultValue:from})),
  field('frt-date-to','Needed to',h('input',{id:'frt-date-to',name:'to',type:'date',defaultValue:to})),
  h('div',{className:'frt-ui-filter-actions'},
   h(Button,{className:'frt-ref-action is-primary',type:'submit',size:'sm'},h(AppIcon,{name:'filter',size:16}),'Apply filters'),
   h(Button,{className:'frt-ref-action',type:'button',variant:'outline',size:'sm','data-action':'frt-finance-filter-reset'},'Clear')),
  h('span',null,'Only the existing signed request projection is searchable. Amounts and requester identities remain outside this projection.'));
}

function RequestActions({row,role,detailBusy,foreign}){
 const id=row.requestId||'';
 const actions=foreign?frtReferenceAttachmentActions(row,role,detailBusy):
  frtReferenceActions(row,role,detailBusy);
 const action=(item,quick=false)=>button(
  quick?actionIcon(item.icon):h('span',{className:'frt-reference-menu-label'},actionIcon(item.icon),h('span',null,item.label)),{
   key:item.label,className:'frt-reference-action'+(item.tone?' is-'+item.tone:''),
   'data-action':item.action||undefined,'data-request-id':item.action?id:undefined,
   'data-frt-section':item.section,disabled:item.disabled===true,
   title:item.title||item.label,'aria-label':item.ariaLabel||item.label});
 return h('div',{className:'frt-ref-row-actions'},
  foreign?button('Open in '+row.companyCode,{
   className:'frt-ref-action','data-action':'frt-finance-detail','data-request-id':id,disabled:detailBusy}):null,
  actions.quick.map(item=>action(item,true)),
  h('details',{className:'frt-ref-more'},
   h('summary',{'aria-label':'Request actions'},actionIcon('ellipsis-vertical',true)),
   h('div',{className:'frt-ref-more-menu'},actions.menu.map(item=>action(item)))));
}

function RegistryRow({row,result,model,detailBusy}){
 const foreign=model.unified&&row.companyCode!==result.companyCode;
 const filed=row.filingStatus==='FILED',filingLabel=filed?'✓ Filed':'Not Filed';
 return h('tr',{'data-frt-react-request':row.requestId||'','data-frt-origin-company':row.companyCode||result.companyCode},
  h('td',{className:'frt-ref-request-name'},button(row.title,{className:'frt-ref-request-open','data-action':'frt-finance-detail','data-request-id':row.requestId||'',disabled:detailBusy})),
  model.unified?h('td',{title:row.companyName||''},row.companyCode):null,
  h('td',{className:'frt-ref-private'},'—'),h('td',{className:'frt-ref-voucher'},row.voucher),
  h('td',null,h('span',{className:'frt-ref-status is-'+registryStatusTone(row)},registryStatusLabel(row))),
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
  h('header',{className:'frt-ref-table-heading'},h('div',null,h('h3',null,'Fund Requests'),h('small',null,subtitle)),h('span',{className:'frt-ref-role'},frtRoleDisplayLabel(result.role))),
  registerAvailable&&result.register.limitedCompanies.length?h('p',{className:'frt-lifecycle-note',role:'status'},
   'Reached the '+count(result.register.visibleLimitPerCompany)+'-request retrieval limit for '+result.register.limitedCompanies.join(', ')+'. Additional requests may exist; refine the search.'):null,
  h(RegistryFilters,{model,searchQuery}),
  h('div',{className:'frt-ref-table-scroll',role:'region',tabIndex:0,'aria-label':'Fund requests table'},h('table',{className:'frt-ref-table','data-frt-react-table':''},
   h('thead',null,h('tr',null,columns.map(column=>h('th',{key:column,scope:'col'},column)))),
   h('tbody',null,shown.length?shown.map(row=>h(RegistryRow,{key:(row.companyCode||result.companyCode)+':'+row.requestId,row,result,model,detailBusy})):
    h('tr',null,h('td',{colSpan:columns.length,className:'frt-ref-empty'},empty))))),
  h('footer',{className:'frt-ref-table-footer'},
   h('div',null,'Showing '+(filteredRows.length?currentPage*pageSize+1:0)+'–'+Math.min((currentPage+1)*pageSize,filteredRows.length)+' of '+filteredRows.length+' matching requests. '+
    (unified?'Attachment upload and download are available directly on all company rows; other actions open in the originating company. ':'')+
    'Request actions, comments and audit history use existing signed backend contracts.'),
   h('nav',{className:'frt-ref-pagination','aria-label':'Fund request pages'},
    button('Previous',{className:'frt-ref-action','data-action':'frt-finance-page','data-page':Math.max(0,currentPage-1),disabled:currentPage===0}),
    h('span',null,'Page '+(currentPage+1)+' of '+pageCount),
    button('Next',{className:'frt-ref-action','data-action':'frt-finance-page','data-page':Math.min(pageCount-1,currentPage+1),disabled:currentPage>=pageCount-1}))));
}
