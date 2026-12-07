import {createElement as h,Fragment} from 'react';
import {orderIntakeHref} from '../../../../order-intake-route.js';
import {nativeEditable} from '../../../../order-intake-editor.js';
import {historicalEditable} from '../../../../order-intake-historical-editor.js';
import {displayValue,displayMoney,displayDate,statusSlug} from '../../registry-display.js';
import {Icon} from './Icon.js';
function RowActions({row,href,compact,disabled}){
 const button=(action,label,icon)=>h('button',{key:action,type:'button','data-action':'oi-'+action,
  'data-oi-action':action,'data-oi-id':row.id,'aria-label':label+' '+row.po_number,
  title:label,disabled},h(Icon,{name:icon,menu:!compact}),compact?null:label);
 const actions=[
  nativeEditable(row)||historicalEditable(row)?button('row-edit','Edit','pencil'):null,
  button('row-confirmation','Create Confirmation','file-text'),
  h('a',{key:'details',href,'aria-label':'View '+row.po_number+' details'},
   h(Icon,{name:'chevron-right',menu:!compact}),compact?null:'View details')
 ];
 return compact?h('div',{className:'oi-inline-actions'},actions):
  h('details',{className:'board-card-actions oi-row-menu'},
   h('summary',{'aria-label':'Actions for '+row.po_number},h(Icon,{name:'ellipsis-vertical',menu:true})),
   h('div',{className:'board-card-actions-list oi-row-menu-list'},actions));
}
function OrderRow({row,route,compact,selection,disabled}){
 const historical=row.record_kind==='legacy',href=orderIntakeHref(route.section,route.filters,row.id);
 const identity=h('td',{className:'oi-order-identity'},h('a',{href},h('strong',null,displayValue(row.po_number))),
  historical?h('span',{className:'oi-history-tag'},'Historical'):null);
 const status=h('td',{key:'status'},h('span',{className:'oi-status-pill oi-status-'+statusSlug(row.status)},
  h('i',{'aria-hidden':'true'}),displayValue(row.status)));
 const amount=h('td',{key:'amount',className:'oi-amount-cell'},h('strong',null,displayMoney(row.po_amount,row.currency)));
 const company=h('td',{key:'company',className:'oi-company-cell'},displayValue(row.company));
 const received=h('td',{key:'received',className:'oi-date-cell'},displayDate(row.date_received));
 const delivery=h('td',{key:'delivery',className:'oi-date-cell'},displayDate(row.delivery_date));
 const columns=[
  h('td',{key:'client',className:'oi-client-cell'},displayValue(row.client_name||row.historical_client_name)),
  h('td',{key:'currency'},h('span',{className:'oi-currency-pill'},displayValue(row.currency))),
  status,amount,
  h('td',{key:'profit',className:'oi-amount-cell oi-profit-cell'},displayMoney(row.gross_profit,row.currency)),
  h('td',{key:'industry'},displayValue(row.industry)),company,
  h('td',{key:'manager'},displayValue(row.account_manager)),received,delivery
 ];
 return h('tr',{className:historical?'oi-historical-row':'','data-oi-react-row':row.id},
  selection?h('td',{className:'oi-select-column'},h('input',{type:'checkbox',name:'order-selection',
   'data-oi-select':row.id,'aria-label':'Select '+row.po_number,defaultChecked:selection.has(row.id),disabled})):null,
  identity,compact?h(Fragment,null,status,amount,company,received,delivery):columns,
  h('td',null,h(RowActions,{row,href,compact,disabled})));
}
export function OrderTable({rows,route,selection=null,disabled=false}){
 if(!rows.length)return h('div',{className:'oi-empty-state','data-oi-react-table':''},
  h(Icon,{name:'search',size:26}),h('strong',null,'No matching orders'),h('p',null,'Try adjusting the search or filters.'));
 const compact=route.section==='search';
 const labels=compact?['PO number','Status','Amount','Company','Date received','Delivery date','Actions']:
  ['PO number','Client name','Currency','Status','PO amount','Gross profit','Industry','Company','Account manager','Date received','Delivery date','Actions'];
 return h('div',{className:'oi-table-scroll',tabIndex:0,'aria-label':'Purchase orders','data-oi-react-table':''},
  h('table',{className:'oi-orders-table'+(compact?' oi-search-table':'')},
   h('thead',null,h('tr',null,selection?h('th',{scope:'col',className:'oi-select-column'},'Select'):null,
    labels.map(label=>h('th',{key:label,scope:'col'},label)))),
   h('tbody',null,rows.map(row=>h(OrderRow,{key:row.id,row,route,compact,selection,disabled})))));
}
