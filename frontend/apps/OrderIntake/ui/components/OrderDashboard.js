import {createElement as h} from 'react';
import {orderIntakeHref} from '../../../../order-intake-route.js';
import {financeSummary} from '../../../../order-intake-analytics.js';
import {projectOrderIntakePipeline} from '../../registry-model.js';
import {Icon} from './Icon.js';
import {OrderTable} from './OrderTable.js';
const value=item=>item??'—';
const colors=['#65bba4','#fb9169','#91a3cc','#e48ab5','#a8d75a','#f0cf42','#d8b784','#a5a9b0'];
function Metric({label,amount,detail,icon}){
 const content=Array.isArray(amount)?amount.map((item,index)=>h('small',{key:index},value(item))):h('strong',null,value(amount));
 return h('article',{className:'oi-metric-card'},
  h('div',null,h('span',null,label),h('span',{className:'oi-metric-icon','aria-hidden':'true'},h(Icon,{name:icon,size:20}))),
  content,detail?h('small',null,detail):null);
}
function Pipeline({rows,statuses,filters}){
 const {phases,total}=projectOrderIntakePipeline(rows,statuses);
 return h('section',{className:'oi-panel oi-pipeline'},
  h('header',{className:'oi-section-heading'},
   h('div',null,h('h2',null,h(Icon,{name:'activity'}),'Pipeline'),h('p',null,total+' orders by workflow phase')),
   h('a',{href:orderIntakeHref('workflow',filters)},'Open workflow board',h(Icon,{name:'arrow-right',size:16}))),
  h('div',{className:'oi-pipeline-track',role:'img','aria-label':phases.map(p=>p.label+' '+p.count).join(', ')},
   phases.map(p=>h('div',{key:p.label,className:'oi-pipeline-segment oi-phase-'+p.className},
    h('meter',{min:0,max:Math.max(1,total),value:p.count,'aria-label':p.label+' '+p.count},p.count)))),
  h('div',{className:'oi-pipeline-grid'},phases.map(p=>h('article',{key:p.label,className:'oi-pipeline-phase'},
   h('span',{className:'oi-phase-dot oi-phase-'+p.className}),h('span',null,p.label),
   h('strong',null,p.count),h('small',null,p.detail||'No orders in this phase')))));
}
function Distribution({title,items}){
 const max=Math.max(1,...items.map(item=>item.count));
 return h('section',{className:'oi-panel oi-breakdown-panel'},h('h2',null,title),
  h('div',{className:'oi-chart-scroll'},items.length?items.slice(0,8).map(({label,count})=>
   h('div',{key:label,className:'oi-distribution'},h('span',null,label),
    h('meter',{'aria-label':label+' orders',min:0,max,value:count},count),h('strong',null,count))):
   h('p',null,'No matching orders.')));
}
function FinanceTable({groups,basis}){
 const historical=basis==='historical',items=groups.filter(g=>g.basis===basis);
 const cell=(g,key)=>h('td',null,g[key]===null?'—':g.currency+' '+g[key],
  h('small',null,g[key+'Count']+' / '+g.count+' with value'));
 return h('section',{className:'oi-panel oi-finance-panel'},
  h('header',null,h('div',null,h('h2',null,historical?'Historical source figures':'Order value & profitability'),
   h('p',null,historical?'Original reported amounts; no VAT or currency conversion is inferred.':
    'Grouped by currency. VAT-inclusive PO value is not recognized accounting revenue.'))),
  items.length?h('div',{className:'oi-table-scroll',tabIndex:0,'aria-label':basis+' financial totals'},
   h('table',{className:'oi-finance-table'},
    h('thead',null,h('tr',null,['Currency','Orders','Order value','Expenses',historical?'Reported profit':'Gross profit'].map(label=>h('th',{key:label,scope:'col'},label)))),
    h('tbody',null,items.map(g=>h('tr',{key:g.currency},h('th',{scope:'row'},g.currency),h('td',null,g.count),
     cell(g,'amount'),cell(g,'expenses'),cell(g,'profit')))))):
   h('p',null,'No matching orders with known currency.'));
}
function AccountDistribution({items}){
 const total=items.reduce((sum,item)=>sum+item.count,0);let offset=0;
 const arcs=items.map(({label,count},index)=>{
  const length=total?count/total*100:0;
  const arc=h('circle',{key:label,cx:60,cy:60,r:45,pathLength:100,fill:'none',
   stroke:colors[index%colors.length],strokeWidth:17,strokeDasharray:length+' '+(100-length),
   strokeDashoffset:-offset,transform:'rotate(-90 60 60)'});
  offset+=length;return arc;
 });
 return h('section',{className:'oi-panel oi-account-panel'},h('h2',null,h(Icon,{name:'users'}),'Account Distribution'),
  h('svg',{className:'oi-donut',viewBox:'0 0 120 120',role:'img','aria-label':'Account distribution by manager'},
   h('circle',{cx:60,cy:60,r:45,fill:'none',stroke:'#e4e7eb',strokeWidth:17}),arcs),
  h('ul',{className:'oi-chart-legend'},items.map(({label,count},index)=>h('li',{key:label},
   h('svg',{viewBox:'0 0 10 10','aria-hidden':'true'},h('circle',{cx:5,cy:5,r:4,fill:colors[index%colors.length]})),
   label,' ',h('strong',null,count)))));
}
function RecentActivity({rows}){
 return h('section',{className:'oi-panel oi-recent-activity'},h('h2',null,h(Icon,{name:'clipboard-list'}),'Recent Orders Activity'),
  h('ul',null,rows.filter(row=>row.archived!==true).slice(0,10).map(row=>h('li',{key:row.id},
   h('div',null,h('strong',null,value(row.po_number)),h('small',null,value(row.date_received))),
   h('span',null,value(row.status))))));
}
export function OrderDashboard({route,model}){
 const p=model.dashboard,rows=model.filtered,complete=!model.partial;
 return h('section',{className:'oi-sales-dashboard','aria-label':'Order Intake overview','data-oi-react-dashboard':''},
  h('p',{className:'oi-dashboard-coverage',...(complete?{}:{role:'status'})},
   complete?'All available registry pages retrieved. Refresh to check for newer records.':
    'Overview figures are provisional until every page is retrieved. Current totals cover the loaded records only.'),
  h('div',{className:'oi-metrics'},
   h(Metric,{label:'Total orders',amount:p.total,detail:p.native+' CRM · '+p.legacy+' historical',icon:'clipboard-list'}),
   h(Metric,{label:'Order value',amount:financeSummary(p.finance,'amount',p.unknownCurrency),detail:'Separate native and reported historical values',icon:'wallet'}),
   h(Metric,{label:'Expenses',amount:financeSummary(p.finance,'expenses',p.unknownCurrency),detail:'Separate native and reported historical expenses',icon:'receipt'}),
   h(Metric,{label:'Active pipeline',amount:p.open,detail:'In progress',icon:'activity'})),
  h('div',{className:'oi-reference-dashboard-grid'},h(AccountDistribution,{items:p.managers}),h(RecentActivity,{rows})),
  h('section',{className:'oi-panel oi-recent-orders'},
   h('header',{className:'oi-section-heading'},
    h('div',null,h('h2',null,h(Icon,{name:'file-text'}),'Recent Orders'),h('p',null,'Latest received orders in the current filter')),
    h('a',{href:orderIntakeHref('all-orders',route.filters)},'View all orders',h(Icon,{name:'arrow-right',size:16}))),
   h(OrderTable,{rows:model.visibleRows,route})),
  h(Pipeline,{rows,statuses:p.statuses,filters:route.filters}),
  h('div',{className:'oi-overview-grid'},
   h(FinanceTable,{groups:p.finance,basis:'native'}),
   h('section',{className:'oi-panel oi-breakdown'},
    h('header',null,h('div',null,h('h2',null,h(Icon,{name:'layout-dashboard'}),'Breakdown'),h('p',null,'Orders by current record attributes'))),
    h(Distribution,{title:'Account distribution by manager',items:p.managers}),
    h(Distribution,{title:'Company',items:p.companies}),
    h(Distribution,{title:'Industry',items:p.industries}),
    h(Distribution,{title:'Monthly orders',items:p.months}))),
  p.finance.some(g=>g.basis==='historical')?h(FinanceTable,{groups:p.finance,basis:'historical'}):null,
  h('div',{className:'oi-dashboard-footnote'},
   'Gross profit is the VAT-exclusive PO amount less procurement expenses. Amounts are grouped by their original currency; no currency conversion is applied. Unknown values are not treated as zero. '+
   p.unknownCurrency+' unknown currency · '+p.unknownReceived+' unknown received date · '+p.unknownStatus+' unknown status.'));
}
