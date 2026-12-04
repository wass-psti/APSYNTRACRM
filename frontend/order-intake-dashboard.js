import {projectSalesIntelligence} from './order-intake-analytics.js';

const esc=value=>String(value??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const phaseDefinitions=[
 {label:'Intake',className:'intake',statuses:['Working on it','Processed']},
 {label:'Procurement',className:'procurement',statuses:['PO Issued to Supplier','PO Acknowledged']},
 {label:'Logistics',className:'logistics',statuses:['Waiting for Delivery','In Transit','Customs Clearance','Delayed']},
 {label:'Receiving & delivery',className:'receiving',statuses:['Arrived','Receiving Report','Delivered']},
 {label:'Completed',className:'completed',statuses:['Collected','Closed']},
 {label:'Cancelled',className:'cancelled',statuses:['Cancelled']}
];
function metric(label,value,detail,icon){
 return '<article class="oi-metric-card"><div><span>'+esc(label)+'</span><span class="oi-metric-icon" aria-hidden="true">'+icon+'</span></div><strong>'+esc(value)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</article>';
}
function countStatus(statuses,status){
 return statuses.find(item=>item.label===status)?.count||0;
}
function pipeline(rows,statuses){
 const known=new Set(phaseDefinitions.flatMap(phase=>phase.statuses));
 const unknown=statuses.filter(item=>!known.has(item.label));
 const phases=phaseDefinitions.map(phase=>({
  ...phase,
  count:phase.statuses.reduce((sum,status)=>sum+countStatus(statuses,status),0),
  detail:phase.statuses.map(status=>status+' '+countStatus(statuses,status)).join(' · ')
 }));
 if(unknown.length)phases.push({label:'Other / unknown',className:'other',count:unknown.reduce((sum,item)=>sum+item.count,0),detail:unknown.map(item=>item.label+' '+item.count).join(' · ')});
 const total=rows.filter(row=>row.archived!==true).length;
 const track=phases.map(phase=>'<div class="oi-pipeline-segment oi-phase-'+phase.className+'"><meter min="0" max="'+Math.max(1,total)+'" value="'+phase.count+'" aria-label="'+esc(phase.label+' '+phase.count)+'">'+phase.count+'</meter></div>').join('');
 return '<section class="oi-panel oi-pipeline"><header class="oi-section-heading"><div><h2>Pipeline</h2><p>'+total+' orders by workflow phase</p></div><a href="#/order-intake/workflow">Open workflow board →</a></header>'+
  '<div class="oi-pipeline-track" role="img" aria-label="'+esc(phases.map(phase=>phase.label+' '+phase.count).join(', '))+'">'+track+'</div>'+
  '<div class="oi-pipeline-grid">'+phases.map(phase=>'<article class="oi-pipeline-phase"><span class="oi-phase-dot oi-phase-'+phase.className+'"></span><span>'+esc(phase.label)+'</span><strong>'+phase.count+'</strong><small>'+esc(phase.detail||'No orders in this phase')+'</small></article>').join('')+'</div></section>';
}
function distribution(title,items){
 const max=Math.max(1,...items.map(item=>item.count));
 return '<section class="oi-panel oi-breakdown-panel"><h2>'+esc(title)+'</h2><div class="oi-chart-scroll">'+
 (items.slice(0,8).map(({label,count})=>'<div class="oi-distribution"><span>'+esc(label)+'</span><meter aria-label="'+esc(label+' orders')+'" min="0" max="'+max+'" value="'+count+'">'+count+'</meter><strong>'+count+'</strong></div>').join('')||'<p>No matching orders.</p>')+'</div></section>';
}
function financeTable(groups,basis){
 const historical=basis==='historical';
 const items=groups.filter(group=>group.basis===basis);
 const value=(group,key)=>group[key]===null?'—':esc(group.currency)+' '+esc(group[key]);
 const cell=(group,key)=>'<td>'+value(group,key)+'<small>'+group[key+'Count']+' / '+group.count+' with value</small></td>';
 const heading=historical?'Historical source figures':'Order value & profitability';
 const profitLabel=historical?'Reported profit':'Gross profit';
 return '<section class="oi-panel oi-finance-panel"><header><div><h2>'+heading+'</h2><p>'+(historical?'Original reported amounts; no VAT or currency conversion is inferred.':'Grouped by currency. VAT-inclusive PO value is not recognized accounting revenue.')+'</p></div></header>'+
 (items.length?'<div class="oi-table-scroll" tabindex="0" aria-label="'+basis+' financial totals"><table class="oi-finance-table"><thead><tr><th scope="col">Currency</th><th scope="col">Orders</th><th scope="col">Order value</th><th scope="col">Expenses</th><th scope="col">'+profitLabel+'</th></tr></thead><tbody>'+
 items.map(group=>'<tr><th scope="row">'+esc(group.currency)+'</th><td>'+group.count+'</td>'+cell(group,'amount')+cell(group,'expenses')+cell(group,'profit')+'</tr>').join('')+'</tbody></table></div>':'<p>No matching orders with known currency.</p>')+'</section>';
}
function accountDistribution(items){
 const colors=['#65bba4','#fb9169','#91a3cc','#e48ab5','#a8d75a','#f0cf42','#d8b784','#a5a9b0'];
 const total=items.reduce((sum,item)=>sum+item.count,0);
 let offset=0;
 const arcs=items.map(({count},i)=>{
  const length=total?count/total*100:0;
  const arc='<circle cx="60" cy="60" r="45" pathLength="100" fill="none" stroke="'+colors[i%colors.length]+'" stroke-width="17" stroke-dasharray="'+length+' '+(100-length)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 60 60)"/>';
  offset+=length;return arc;
 }).join('');
 return '<section class="oi-panel oi-account-panel"><h2>Account Distribution</h2><svg class="oi-donut" viewBox="0 0 120 120" role="img" aria-label="Account distribution by manager"><circle cx="60" cy="60" r="45" fill="none" stroke="#e4e7eb" stroke-width="17"/>'+arcs+'</svg><ul class="oi-chart-legend">'+items.map(({label,count},i)=>'<li><svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="'+colors[i%colors.length]+'"/></svg>'+esc(label)+' <strong>'+count+'</strong></li>').join('')+'</ul></section>';
}
function recentActivity(rows){
 return '<section class="oi-panel oi-recent-activity"><h2>Recent Orders Activity</h2><ul>'+rows.filter(row=>row.archived!==true).slice(0,10).map(row=>'<li><div><strong>'+esc(row.po_number)+'</strong><small>'+esc(row.date_received)+'</small></div><span>'+esc(row.status)+'</span></li>').join('')+'</ul></section>';
}
function metricFinance(groups,key){
 const native=groups.filter(group=>group.basis==='native');
 return native.length===1&&native[0][key]!==null?native[0].currency+' '+native[0][key]:native.length?'See totals':'—';
}
export function renderSalesDashboard(rows,{recentOrders='',complete=false}={}){
 const p=projectSalesIntelligence(rows);
 return '<section class="oi-sales-dashboard" aria-label="Order Intake overview">'+
 (!complete?'<p class="oi-dashboard-coverage" role="status">Overview figures are provisional until every page is retrieved. Current totals cover the loaded records only.</p>':'<p class="oi-dashboard-coverage">All available registry pages retrieved. Refresh to check for newer records.</p>')+
 '<div class="oi-metrics">'+metric('Total orders',p.total,p.native+' CRM · '+p.legacy+' historical','▱')+
 metric('Order value',metricFinance(p.finance,'amount'),'Native PO value by currency','
 '<div class="oi-overview-grid">'+
 financeTable(p.finance,'native')+
 '<section class="oi-panel oi-breakdown"><header><div><h2>Breakdown</h2><p>Orders by current record attributes</p></div></header>'+
 distribution('Account distribution by manager',p.managers)+distribution('Company',p.companies)+distribution('Industry',p.industries)+distribution('Monthly orders',p.months)+'</section>'+
 '</div>'+
 (p.finance.some(group=>group.basis==='historical')?'<details class="oi-history-finance"><summary>Historical source financial figures</summary>'+financeTable(p.finance,'historical')+'</details>':'')+
 '<div class="oi-dashboard-footnote">Gross profit is the VAT-exclusive PO amount less procurement expenses. Amounts are grouped by their original currency; no currency conversion is applied. Unknown values are not treated as zero. '+p.unknownCurrency+' unknown currency · '+p.unknownReceived+' unknown received date · '+p.unknownStatus+' unknown status.</div></section>';
}
)+
 metric('Expenses',metricFinance(p.finance,'expenses'),'Known native procurement costs','▣')+
 metric('Active pipeline',p.open,'In progress','⌁')+'</div>'+
 '<div class="oi-reference-dashboard-grid">'+accountDistribution(p.managers)+recentActivity(rows)+'</div>'+
 '<section class="oi-panel oi-recent-orders"><header class="oi-section-heading"><div><h2>Recent Orders</h2><p>Latest received orders in the current filter</p></div><a href="#/order-intake/all-orders">View all orders →</a></header>'+recentOrders+'</section>'+
 pipeline(rows,p.statuses)+
 '<div class="oi-overview-grid">'+
 financeTable(p.finance,'native')+
 '<section class="oi-panel oi-breakdown"><header><div><h2>Breakdown</h2><p>Orders by current record attributes</p></div></header>'+
 distribution('Account distribution by manager',p.managers)+distribution('Company',p.companies)+distribution('Industry',p.industries)+distribution('Monthly orders',p.months)+'</section>'+
 '</div>'+
 '<section class="oi-panel oi-recent-orders"><header class="oi-section-heading"><div><h2>Recent orders</h2><p>Latest received orders in the current filter</p></div><a href="#/order-intake/all-orders">View all orders →</a></header>'+recentOrders+'</section>'+
 (p.finance.some(group=>group.basis==='historical')?'<details class="oi-history-finance"><summary>Historical source financial figures</summary>'+financeTable(p.finance,'historical')+'</details>':'')+
 '<div class="oi-dashboard-footnote">Gross profit is the VAT-exclusive PO amount less procurement expenses. Amounts are grouped by their original currency; no currency conversion is applied. Unknown values are not treated as zero. '+p.unknownCurrency+' unknown currency · '+p.unknownReceived+' unknown received date · '+p.unknownStatus+' unknown status.</div></section>';
}
