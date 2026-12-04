import {projectFRTWorkflowProgress} from './frt-workflow-progress.js';
import {lucideSvgMarkup} from './lucide-icons.js?v=cp-crm-icon-01b';
/** FRT signed safe reads; only existing server-authorized date corrections mutate. */
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const count=v=>Number.isSafeInteger(v)&&v>=0?String(v):'—';
const formatAmount=value=>{
 if(typeof value!=='string'||!/^\d{1,30}(?:\.\d{1,2})?$/.test(value))return '—';
 const [whole,fraction='']=value.split('.');
 return whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+fraction.padEnd(2,'0');
};
const signedAmountCents=value=>{
 if(typeof value!=='string'||! /^-?\d{1,30}(?:\.\d{1,2})?$/.test(value))return 0n;
 const negative=value.startsWith('-'),plain=negative?value.slice(1):value;
 const cents=amountCents(plain);
 return negative?-cents:cents;
};
const formatSignedAmount=value=>{
 const cents=signedAmountCents(value),absolute=cents<0n?-cents:cents;
 const decimal=(absolute/100n).toString()+'.'+(absolute%100n).toString().padStart(2,'0');
 return (cents<0n?'-':'')+'₱'+formatAmount(decimal);
};
const amountCents=value=>{
 if(typeof value!=='string'||!/^\d{1,30}(?:\.\d{1,2})?$/.test(value))return 0n;
 const [whole,fraction='']=value.split('.');
 return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
};
const chartPercent=(value,maximum)=>{
 const max=maximum>0n?maximum:1n;
 return Math.min(100,Number(value*10000n/max)/100).toFixed(2);
};
const monthLabel=value=>{
 const [year,month]=value.split('-').map(Number);
 return new Date(Date.UTC(year,month-1,1)).toLocaleDateString('en-PH',{
  month:'short',year:'2-digit',timeZone:'UTC'
 });
};
function renderCategoryBreakdown(analytics){
 if(!analytics)return '<div class="frt-exec-empty"><strong>Category breakdown unavailable</strong><p>Signed financial aggregates are not currently available. The existing Fund Tracker remains usable.</p></div>';
 if(!analytics.topCategories.length)return '<div class="frt-exec-empty"><strong>No categorized request items</strong><p>No expense-category line items were found for this company.</p></div>';
 const maximum=analytics.topCategories.reduce((max,item)=>amountCents(item.requestedAmount)>max?amountCents(item.requestedAmount):max,0n);
 return '<div class="frt-exec-category-list" aria-label="Top requested expense categories">'+
  analytics.topCategories.map(item=>'<div class="frt-exec-category-row"><div class="frt-exec-category-heading"><span>'+
   escape(item.category)+'</span><b>'+formatAmount(item.requestedAmount)+'</b></div><progress class="frt-exec-track" max="100" value="'+chartPercent(amountCents(item.requestedAmount),maximum)+'" aria-label="'+escape(item.category)+' requested amount"></progress></div>').join('')+'</div>';
}
function renderMonthlyTrend(analytics){
 if(!analytics)return '<div class="frt-exec-empty"><strong>Six-month trend unavailable</strong><p>Signed financial aggregates are not currently available. No trend values are estimated.</p></div>';
 const maximum=analytics.monthlyTrend.reduce((max,item)=>{
  const requested=amountCents(item.requestedAmount),spent=amountCents(item.spentAmount);
  return requested>max?(requested>spent?requested:spent):(spent>max?spent:max);
 },0n);
 return '<div class="frt-exec-trend" aria-label="Six-month requested and spent amounts">'+
  '<div class="frt-exec-trend-legend"><span><i class="is-requested"></i>Requested</span><span><i class="is-spent"></i>Spent</span></div>'+
  analytics.monthlyTrend.map(item=>'<div class="frt-exec-month-row"><span class="frt-exec-month-label">'+
   monthLabel(item.month)+'</span><div class="frt-exec-month-series">'+
   '<div><small>Requested</small><progress class="is-requested" max="100" value="'+chartPercent(amountCents(item.requestedAmount),maximum)+'" aria-label="Requested"></progress><b>'+
   formatAmount(item.requestedAmount)+'</b></div><div><small>Spent</small><progress class="is-spent" max="100" value="'+chartPercent(amountCents(item.spentAmount),maximum)+'" aria-label="Spent"></progress><b>'+formatAmount(item.spentAmount)+'</b></div>'+
   '</div></div>').join('')+'</div>';
}

import {frtActionSpec} from './frt-board-domain-actions.js';
import {describeFRTBankExecution} from './frt-bank-execution.js';
const editRoles=new Set(['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER']);
const statusTone=value=>{
 const v=String(value||'').toUpperCase();
 if(['CLOSED','DONE','COMPLETED','APPROVED'].includes(v))return 'completed';
 if(v.includes('PENDING'))return 'pending';
 if(['REJECTED','BLOCKED'].includes(v))return 'blocked';
 return 'working';
};
const friendlyStatus=value=>String(value||'—').replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
const statusGroup=value=>{
 const status=String(value||'').toUpperCase();
 if(status.includes('PENDING'))return 'pending';
 if(['CLOSED','DONE','COMPLETED','APPROVED'].includes(status))return 'completed';
 if(status.includes('PROGRESS')||status.includes('WORKING')||status==='PROCESSING')return 'in_progress';
 return 'other';
};
const matchesStatusFilter=(row,filter)=>{
 if(filter==='all')return true;
 if(['pending','in_progress','completed'].includes(filter))return statusGroup(row.status)===filter;
 return row.status===filter;
};
const validDateFilter=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 !Number.isNaN(new Date(value+'T00:00:00.000Z').getTime())&&
 new Date(value+'T00:00:00.000Z').toISOString().slice(0,10)===value;
const clamp=n=>Math.max(0,Math.min(100,Number(n)||0));
function chartDonut(summary){
 const values=[summary?.completed||0,summary?.in_progress||0,summary?.pending||0];
 const sum=values.reduce((a,b)=>a+b,0);
 const total=Math.max(sum,summary?.total_requests||0,1);
 let offset=0;
 const arcs=values.map((value,i)=>{
  const span=clamp(100*value/total);
  const circle='<circle cx="60" cy="60" r="43" fill="none" stroke="'+
   ['#f0a7a5','#a8c7e4','#b6e4c6'][i]+'" stroke-width="18" stroke-dasharray="'+
   span.toFixed(2)+' '+(100-span).toFixed(2)+'" stroke-dashoffset="'+(-offset).toFixed(2)+
   '" pathLength="100" transform="rotate(-90 60 60)"/>';
  offset+=span;return circle;
 }).join('');
 return '<svg class="frt-ref-donut" viewBox="0 0 120 120" role="img" aria-label="Request distribution: '+
  values[0]+' completed, '+values[1]+' in progress, '+values[2]+' pending approval">'+
  '<circle cx="60" cy="60" r="43" fill="none" stroke="#e7ebf2" stroke-width="18"/>'+arcs+
  '<text x="60" y="64" text-anchor="middle" class="frt-ref-donut-center">'+count(summary?.total_requests)+'</text></svg>';
}
function chartBars(summary){
 const values=[summary?.completed||0,summary?.in_progress||0,summary?.pending||0];
 const max=Math.max(1,...values);
 const bars=values.map((value,i)=>{
  const x=58+i*105,height=Math.round(111*value/max);
  return '<rect x="'+x+'" y="'+(144-height)+'" width="64" height="'+height+
    '" rx="5" fill="'+['#f0a7a5','#a7c6e5','#b6e4c6'][i]+'"/>'+
    '<text x="'+(x+32)+'" y="'+(137-height)+'" text-anchor="middle" class="frt-ref-chart-number">'+value+'</text>';
 }).join('');
 return '<svg viewBox="0 0 370 182" class="frt-ref-bars" role="img" aria-label="Request status comparison: '+
  values[0]+' completed, '+values[1]+' in progress, '+values[2]+' pending approval">'+
  '<path d="M38 30H360 M38 58H360 M38 86H360 M38 114H360 M38 144H360" stroke="#e9edf4" fill="none"/>'+bars+
  '<text x="90" y="165" text-anchor="middle">Completed</text><text x="195" y="165" text-anchor="middle">In progress</text>'+
  '<text x="300" y="165" text-anchor="middle">Pending</text></svg>';
}

/** The OPEX reference is an aggregate read, never a source of new finance authority. */
function renderOpexLineChart(analytics,{spentOnly=false}={}){
 if(!analytics)return '<div class="frt-exec-empty"><strong>Trend unavailable</strong><p>The signed company financial aggregate is unavailable. No values have been estimated.</p></div>';
 const months=analytics.monthlyTrend;
 const amountFor=item=>spentOnly?[amountCents(item.spentAmount)]:
  [amountCents(item.requestedAmount),amountCents(item.spentAmount)];
 const maxima=months.flatMap(amountFor);
 const maximum=maxima.reduce((a,b)=>a>b?a:b,0n);
 const denominator=maximum>0n?maximum:1n;
 const x=i=>52+i*112;
 const y=amount=>214-Number(amount*16800n/denominator)/100;
 const points=key=>months.map((item,i)=>x(i)+','+y(amountCents(item[key])).toFixed(2)).join(' ');
 const grids=[0,1,2,3,4].map(i=>{
  const yAxis=214-i*42;
  return '<line x1="46" x2="620" y1="'+yAxis+'" y2="'+yAxis+'" stroke="#e4ebf4"/>';
 }).join('');
 const requested=spentOnly?'':'<polyline points="'+points('requestedAmount')+
  '" fill="none" stroke="#ee9c9e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
 const spent='<polyline points="'+points('spentAmount')+
  '" fill="none" stroke="#91b8db" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
 const labels=months.map((item,i)=>'<text x="'+x(i)+'" y="238" text-anchor="middle">'+escape(monthLabel(item.month))+'</text>').join('');
 const legend=spentOnly?'':'<span><i class="frt-opex-dot is-requested"></i>Requested</span>';
 const summary=months.map(item=>escape(monthLabel(item.month))+': requested '+formatAmount(item.requestedAmount)+
  ', submitted liquidation '+formatAmount(item.spentAmount)).join('; ');
 return '<div class="frt-opex-line-chart"><svg role="img" aria-label="'+escape(
  spentOnly?'Monthly submitted liquidation amounts':'Monthly requested amounts and submitted liquidation amounts'
 )+'" viewBox="0 0 660 255" preserveAspectRatio="xMidYMid meet">'+grids+requested+spent+labels+
  '</svg><div class="frt-opex-legend">'+legend+
  '<span><i class="frt-opex-dot is-spent"></i>Submitted liquidation</span></div>'+
  '<details class="frt-opex-values"><summary>View exact monthly amounts</summary><p>'+summary+'</p></details></div>';
}
function renderOpexUnavailable(title,explanation){
 return '<div class="frt-exec-empty frt-opex-source-unavailable" role="status"><strong>'+escape(title)+
  '</strong><p>'+escape(explanation)+'</p></div>';
}

function renderFRTLiquidationAging(result){
 const aging=result.aging;
 const heading='<header><div><h3>Liquidation aging</h3>'+
  '<p>Signed '+escape(result.companyCode)+' aggregate · 72 hours after recorded bank execution</p></div></header>';
 if(result.agingStatus!=='PASS'||!aging)
  return '<section class="frt-exec-panel frt-exec-aging frt-exec-aging-unavailable" aria-label="Liquidation aging">'+
   heading+'<p class="frt-exec-aging-empty" role="status">Signed company aging is unavailable; no overdue totals are inferred from GM verification.</p></section>';
 const metrics=[
  ['Awaiting bank execution',aging.awaiting_bank_execution,'is-awaiting'],
  ['Due after 24 hours',aging.on_track,'is-on-track'],
  ['Due within 24 hours',aging.due_soon,'is-due-soon'],
  ['Overdue',aging.overdue,'is-overdue'],
  ['Liquidation approved',aging.completed,'is-approved']
 ];
 return '<section class="frt-exec-panel frt-exec-aging" aria-label="Liquidation aging">'+heading+
  '<div class="frt-exec-aging-grid" role="list">'+metrics.map(([label,value,tone])=>
   '<article class="frt-exec-aging-card '+tone+'" role="listitem">'+
   '<span class="frt-exec-aging-label">'+escape(label)+'</span>'+
   '<strong class="frt-exec-aging-value">'+count(value)+'</strong></article>').join('')+
  '</div><p class="frt-exec-aging-disclosure"><strong>Pending: '+count(aging.pending_total)+
  '.</strong> Bank execution reflects staff-entered evidence, not bank API confirmation. Unrecorded disbursements have no computed deadline. Approved liquidation is excluded from overdue totals.</p></section>';
}
function renderFRTExecutiveDashboard(result){
 const summary=result.summary||{},analytics=result.analytics;
 const metrics=[
  ['Requested',analytics?formatAmount(analytics.requestedTotal):'—',
   analytics?'Total requested across active company records':'Signed aggregate data unavailable','violet',lucideSvgMarkup('list-checks',{size:16})],
  ['Spent',analytics?formatAmount(analytics.spentTotal):'—',
   analytics?'Submitted liquidation totals for this company':'Signed aggregate data unavailable','teal',lucideSvgMarkup('check',{size:16})],
  ['Budget Utilization','—','No authoritative company budget source is present in the current FRT schema','blue',lucideSvgMarkup('clock',{size:16})],
  ['Pending Liquidation',count(summary.pending_liquidation_count),'Verified company-scoped request count','rose',lucideSvgMarkup('triangle-alert',{size:16})]
 ];
 return '<section class="frt-exec-dashboard" aria-label="Executive Dashboard for '+escape(result.companyCode)+'">'+
  '<header class="frt-exec-heading"><div><span class="frt-exec-eyebrow">'+escape(result.companyCode)+' / FINANCIAL OVERVIEW</span>'+
  '<h2>Executive Dashboard</h2><p>Company-scoped fund request performance and workflow health.</p></div>'+
  '<span class="frt-exec-source">Signed company aggregates</span></header>'+
  '<div class="frt-exec-kpis">'+metrics.map(([label,value,note,tone,icon])=>
   '<article class="frt-exec-kpi frt-exec-'+tone+'"><div><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div>'+
   '<i aria-hidden="true">'+icon+'</i></article>').join('')+'</div>'+
  '<div class="frt-exec-grid">'+
   '<section class="frt-exec-panel"><header><div><h3>Request Status Pipeline</h3><p>Verified workflow counts for '+escape(result.companyCode)+'</p></div></header>'+
    chartDonut(summary)+'<div class="frt-ref-legend"><button type="button" data-action="frt-finance-filter-status" data-status="completed"><i class="frt-ref-dot is-complete"></i>Completed <b>'+count(summary.completed)+'</b></button>'+
    '<button type="button" data-action="frt-finance-filter-status" data-status="in_progress"><i class="frt-ref-dot is-progress"></i>In progress <b>'+count(summary.in_progress)+'</b></button>'+
    '<button type="button" data-action="frt-finance-filter-status" data-status="pending"><i class="frt-ref-dot is-pending"></i>Pending approval <b>'+count(summary.pending)+'</b></button></div></section>'+
   '<section class="frt-exec-panel"><header><div><h3>Top 5 Expense Categories</h3><p>Requested line-item totals · '+escape(result.companyCode)+'</p></div></header>'+
    renderCategoryBreakdown(analytics)+'</section>'+
   '<section class="frt-exec-panel frt-exec-panel-wide"><header><div><h3>Requested vs. Spent — Last 6 Months</h3><p>Request creation month versus liquidation submission month</p></div></header>'+
    renderMonthlyTrend(analytics)+'</section>'+
  '</div>'+renderFRTLiquidationAging(result)+'<p class="frt-exec-disclosure">Requested totals use active, non-archived fund requests. Spent totals use the latest currently saved submitted liquidation record per request; resubmission replaces the prior snapshot. This is not a historical revision ledger or a verified bank-transfer total. Category totals use requested line items. Monthly requested values are grouped by request creation date; spent values by liquidation submission date. Budget utilization and the 90% warning remain unavailable until an authoritative company budget source exists.</p>'+
  '</section>';
}

function renderFRTICMatrixTable(title,description,matrix,companies,rowLabel){
 const headers=companies.map(c=>'<th scope="col">'+escape(c.code)+'</th>').join('');
 const rows=companies.map(row=>{
  const cells=companies.map(column=>{
   if(row.code===column.code)return '<td class="is-diagonal">—</td>';
   const item=matrix.find(x=>x.rowCompanyCode===row.code&&x.columnCompanyCode===column.code);
   return '<td class="frt-ic-money">'+(item?'₱'+formatAmount(item.amount):'₱0.00')+'</td>';
  }).join('');
  return '<tr><th scope="row">'+escape(row.code)+'</th>'+cells+'</tr>';
 }).join('');
 return '<section class="frt-ic-matrix-panel"><header><div><h4>'+escape(title)+
  '</h4><p>'+escape(description)+'</p></div></header><div class="frt-ic-table-scroll"><table class="frt-ic-matrix-table">'+
  '<thead><tr><th scope="col">'+escape(rowLabel)+'</th>'+headers+'</tr></thead><tbody>'+rows+
  '</tbody></table></div></section>';
}
function renderFRTIntercompanyMatrix(result){
 const snapshot=result.icSnapshot;
 const canWrite=['GENERAL_MANAGER','FINANCE_MANAGER','FINANCE_APPROVER'].includes(result.role);
 if(!snapshot){
  const detail=result.icStatus==='INVALID_CONTRACT'
   ?'The signed intercompany ledger response did not match the expected contract. No balances are displayed.'
   :'The intercompany ledger service is not available yet. Existing FRT workflows remain usable.';
  return '<section id="frt-intercompany-ledger" class="frt-opex-ic frt-ic-dashboard"><header><div><h3>Risk-Aware IC Matrix</h3>'+
   '<p>Bilateral intercompany receivables, payables and loan maturity</p></div><span>Unavailable</span></header>'+
   renderOpexUnavailable('Intercompany ledger unavailable',detail)+
   '<button type="button" class="frt-ic-row-action" data-action="frt-ic-retry-read">'+
   'Retry signed ledger read</button><p class="frt-ic-disclosure">Retry performs a read only. '+
   'It cannot create or repeat any financial transaction.</p></section>';
 }
 const summary=snapshot.summary;
 const metric=(label,value,note,tone='')=>'<article class="frt-ic-metric '+tone+'"><span>'+escape(label)+
  '</span><strong>'+value+'</strong><small>'+escape(note)+'</small></article>';
 const entityRows=snapshot.entities.map(row=>'<tr><th scope="row">'+escape(row.companyCode)+'</th>'+
  '<td>₱'+formatAmount(row.receivables)+'</td><td>₱'+formatAmount(row.payables)+'</td>'+
  '<td class="frt-ic-net '+(signedAmountCents(row.netPosition)>=0n?'is-positive':'is-negative')+'">'+
  formatSignedAmount(row.netPosition)+'</td></tr>').join('');
 const loanRows=snapshot.loans.length?snapshot.loans.map(row=>'<tr><td><strong>'+escape(row.lenderCode)+
  '</strong></td><td>'+escape(row.borrowerCode)+'</td><td>₱'+formatAmount(row.originalAmount)+
  '</td><td class="frt-ic-money">₱'+formatAmount(row.outstandingBalance)+'</td><td>'+escape(row.issueDate)+
  '</td><td>'+count(row.daysOutstanding)+'</td><td>'+escape(row.maturityDate)+'</td><td><span class="frt-ic-risk is-'+
  escape(row.riskStatus.toLowerCase())+'">'+escape(row.riskStatus.replaceAll('_',' '))+'</span></td></tr>').join(''):
  '<tr><td colspan="8" class="frt-ic-empty-cell">No active intercompany loans.</td></tr>';
 const obligationRows=snapshot.obligations.length?snapshot.obligations.map(row=>{
  const settle=canWrite&&amountCents(row.outstandingAmount)>0n
   ?'<button type="button" class="frt-ic-row-action" data-action="frt-ic-settle" data-obligation-id="'+
    escape(row.id)+'" data-reference="'+escape(row.reference)+'">Record settlement</button>':'';
  return '<tr><td><strong>'+escape(row.reference)+'</strong><small>'+escape(row.kind)+'</small></td>'+
   '<td>'+escape(row.creditorCode)+'</td><td>'+escape(row.debtorCode)+'</td>'+
   '<td>₱'+formatAmount(row.principalAmount)+'</td><td>₱'+formatAmount(row.settledAmount)+'</td>'+
   '<td class="frt-ic-money">₱'+formatAmount(row.outstandingAmount)+'</td><td>'+escape(row.dueOn||'—')+'</td>'+
   '<td><span class="frt-ic-risk is-'+escape(row.riskStatus.toLowerCase())+'">'+
   escape(row.riskStatus.replaceAll('_',' '))+'</span></td><td>'+settle+'</td></tr>';
 }).join(''):'<tr><td colspan="9" class="frt-ic-empty-cell">No intercompany obligations recorded. Add opening balances from verified source documents.</td></tr>';
 const writeButton=canWrite?'<button type="button" class="frt-ic-primary-action" data-action="frt-ic-new-obligation">'+lucideSvgMarkup('plus',{size:14})+' New Intercompany Entry</button>':
  '<span class="frt-ic-readonly-note">Read-only FRT access</span>';
 return '<section id="frt-intercompany-ledger" class="frt-opex-ic frt-ic-dashboard" aria-label="Risk-Aware Intercompany Matrix">'+
  '<header class="frt-ic-heading"><div><h3>Risk-Aware IC Matrix</h3>'+
   '<p>Bilateral exposure monitor · '+snapshot.companies.map(c=>escape(c.code)).join(' · ')+
   ' · As of '+escape(snapshot.asOfDate)+'</p></div><div class="frt-ic-heading-actions">'+
   '<span class="frt-ic-balanced">'+lucideSvgMarkup('check',{size:14})+' Internally balanced</span>'+writeButton+'</div></header>'+
  '<div class="frt-ic-metrics">'+
   metric('Total Receivables','₱'+formatAmount(summary.totalReceivables),'Outstanding creditor exposure')+
   metric('Total Payables','₱'+formatAmount(summary.totalPayables),'Outstanding debtor obligations')+
   metric('Net Intercompany Position','₱'+formatAmount(summary.netIntercompanyPosition),'Consolidated bilateral net')+
   metric('Active Loans',count(summary.activeLoanCount),'₱'+formatAmount(summary.activeLoanBalance)+' outstanding')+
   metric('Overdue Items',count(summary.overdueCount),'Past maturity date','is-risk')+
   metric('High Exposure Pairs',count(summary.highExposurePairCount),'At or above ₱'+formatAmount(summary.exposureThreshold),'is-risk')+
  '</div>'+
  '<section class="frt-ic-entity-panel"><header><div><h4>Net Intercompany Position by Entity</h4>'+
   '<p>Receivables less payables for each company</p></div></header><div class="frt-ic-table-scroll"><table class="frt-ic-data-table">'+
   '<thead><tr><th>Entity</th><th>Total Receivables</th><th>Total Payables</th><th>Net Position</th></tr></thead><tbody>'+
   entityRows+'</tbody></table></div></section>'+
  '<div class="frt-ic-matrix-grid">'+
   renderFRTICMatrixTable('Receivables Matrix (Lender Exposure)','Creditor company ↓ · Debtor company →',snapshot.receivablesMatrix,snapshot.companies,'Creditor ↓ / Debtor →')+
   renderFRTICMatrixTable('Payables Matrix (Borrower Obligation)','Debtor company ↓ · Creditor company →',snapshot.payablesMatrix,snapshot.companies,'Debtor ↓ / Creditor →')+
  '</div>'+
  '<section class="frt-ic-entity-panel"><header><div><h4>Active Intercompany Loans</h4>'+
   '<p>Outstanding principal and maturity risk</p></div></header><div class="frt-ic-table-scroll"><table class="frt-ic-data-table frt-ic-wide-table">'+
   '<thead><tr><th>Lender</th><th>Borrower</th><th>Original Amount</th><th>Outstanding Balance</th><th>Issue Date</th><th>Days Outstanding</th><th>Maturity</th><th>Status</th></tr></thead><tbody>'+
   loanRows+'</tbody></table></div></section>'+
  '<section class="frt-ic-entity-panel"><header><div><h4>Intercompany Obligations &amp; Settlements</h4>'+
   '<p>Latest '+snapshot.obligations.length+' ledger entries · record partial or full settlement against an outstanding balance</p></div></header>'+
   '<div class="frt-ic-table-scroll"><table class="frt-ic-data-table frt-ic-wide-table">'+
   '<thead><tr><th>Reference / Type</th><th>Creditor</th><th>Debtor</th><th>Principal</th><th>Settled</th><th>Outstanding</th><th>Due Date</th><th>Risk</th><th>Action</th></tr></thead><tbody>'+
   obligationRows+'</tbody></table></div></section>'+
  '<div class="frt-ic-disclosure"><strong>Ledger basis</strong><p>'+escape(snapshot.disclosure)+
   ' Entries are recorded from source documents by an existing FRT finance role. Recording an obligation or settlement does not initiate a bank transfer, certify a payment, or confirm the counterparty’s books. High exposure threshold: ₱'+
   formatAmount(summary.exposureThreshold)+'.</p></div></section>';
}

function renderFRTOpexAnalytics(result){
 const analytics=result.analytics;
 const summary=result.summary||{};
 const metrics=[
  ['Total Requested',analytics?formatAmount(analytics.requestedTotal):'—','Active, non-archived requests'],
  ['Submitted Liquidation',analytics?formatAmount(analytics.spentTotal):'—','Latest saved liquidation submissions'],
  ['Budget Used','—','Company budget source not connected'],
  ['Pending Liquidations',count(summary.pending_liquidation_count),'Verified company-scoped request count']
 ];
 const panel=(title,description,content,extra='')=>
  '<section class="frt-exec-panel '+extra+'"><header><div><h3>'+escape(title)+
  '</h3><p>'+escape(description)+'</p></div></header>'+content+'</section>';
 return '<section class="frt-exec-dashboard frt-opex-dashboard" aria-label="OPEX Analytics for '+escape(result.companyCode)+'">'+
  '<header class="frt-opex-toolbar"><div><h2>OPEX Analytics</h2><small>FINANCIAL COMMAND CENTER · '+escape(result.companyCode)+'</small></div>'+
   '<div class="frt-opex-toolbar-actions"><span class="frt-exec-source">Signed company aggregates · Last six months</span>'+
   '<button type="button" class="frt-ref-action" data-action="frt-finance-ledger">Open Intercompany Ledger</button></div></header>'+
  '<div class="frt-exec-kpis">'+metrics.map(([label,value,note])=>
   '<article class="frt-exec-kpi"><div><span>'+escape(label)+'</span><strong>'+value+
   '</strong><small>'+escape(note)+'</small></div></article>').join('')+'</div>'+
  '<div class="frt-exec-grid frt-opex-reference-grid">'+
   panel('Requested vs. Liquidated Trend','Six-month company-scoped comparison · not an approved budget',
    renderOpexLineChart(analytics),'frt-opex-chart-main')+
   panel('Category Breakdown','Top 5 categories by requested line-item value',
    renderCategoryBreakdown(analytics))+
   panel('Department Performance Matrix','Budget and department expense allocations',
    renderOpexUnavailable('Department financial allocation unavailable',
     'The signed FRT aggregate does not provide department budgets or department-level spent totals.'))+
   panel('Burn Rate Analysis','Submitted liquidation volume by month',
    renderOpexLineChart(analytics,{spentOnly:true}))+
  '</div>'+
  '<section class="frt-opex-pending"><div><h3>Pending Liquidations</h3>'+
   '<p>Authorized company-scoped workflow count; private request details are not included in this aggregate.</p></div>'+
   '<strong aria-label="'+count(summary.pending_liquidation_count)+' pending liquidations">'+
   count(summary.pending_liquidation_count)+'</strong></section>'+
  renderFRTLiquidationAging(result)+renderFRTIntercompanyMatrix(result)+
  '<p class="frt-exec-disclosure">All figures are sourced from signed '+escape(result.companyCode)+
   ' aggregates. Requested means non-archived fund requests, not an approved budget. Submitted liquidation is the latest saved liquidation snapshot, not proof of a bank payment. Category totals represent requested line items, not actual categorized spend. Budget utilization, department allocations, individual financial row details require separate authorized data contracts; aging is provided only as signed company aggregates.</p>'+
  '</section>';
}
function renderFRTWorkflowTimeline(detail){
 const stages=projectFRTWorkflowProgress(detail);
 if(!stages)return '';
 return '<section class="frt-lifecycle" aria-label="Signed fund request lifecycle">'+
  '<h3>Request lifecycle</h3><p>Verified request state, not a bank-payment confirmation or a new approval authority.</p>'+
  '<ol>'+stages.map(stage=>'<li class="frt-lifecycle-'+escape(stage.state)+'">'+
   '<strong>'+escape(stage.title)+'</strong><span>'+escape(stage.detail)+'</span></li>').join('')+'</ol>'+
  '<p class="frt-lifecycle-note">GM verification alone is not that timestamp. The liquidation deadline requires separate signed bank-execution evidence.</p></section>';
}
function renderFRTManual(result){
 const items=[
  ['1. Create a request','Use the company selector to choose an authorized company. Open New Fund Request, complete expense categories, payee and recipient details, and provide the project purpose. Submission uses the signed central FRT writer. It starts PENDING_APPROVAL and allocates a unique voucher on creation.'],
  ['2. Finance approval','An eligible signed finance approver reviews the authoritative request. Approval, rejection and revocation are existing audited server actions; request details show candidate actions only.'],
  ['3. General Manager verification','After finance approval, the General Manager may record verification and an optional reference. This is not proof that BPI, UBP, GCash or BizLink executed a payment.'],
  ['3a. Bank execution evidence','An existing finance role can record the actual bank execution timestamp, bank and transaction reference when the signed server snapshot confirms eligibility after finance approval. GM verification is not payment evidence. The 72-hour liquidation due time is derived only from the signed bank event; it is not bank-API verification.'],
  ['4. Submit and approve liquidation','The receipt-level liquidation form uses the existing signed snapshot and revision-bound submission contract. Submission and review remain separate business events; every saved receipt is checked by signed readback.'],
  ['5. Close or archive','Closing requires the existing finance/lifecycle checks and an approved liquidation. Archive listing and restoration use the existing signed contracts; archived requests retain their financial history.'],
  ['6. OPEX and intercompany','Executive and OPEX figures use signed company aggregates. The separate Risk-Aware IC ledger is document-backed and does not infer obligations from free-text fund-source names.'],
  ['7. Current parity and remaining integrations','The CRM-native application includes the ten-minute duplicate guard, 24-hour draft recovery with a ten-second save delay, saved recipients/QR, balanced accounting, voucher PDF output, company profiles, comments, audit history, notifications, the persisted intercompany ledger and the 72-hour liquidation deadline. General request-file attachments and Purchase Order synchronization remain separate integrations. Notifications refresh on demand; no background poller is used.']
 ];
 return '<section class="frt-exec-dashboard" aria-label="Fund Released Tracker user manual">'+
  '<header class="frt-exec-heading"><div><span class="frt-exec-eyebrow">'+escape(result.companyCode)+' / HELP</span>'+
  '<h2>Fund Released Tracker — User Manual</h2><p>Signed request-to-liquidation process, adapted from the provided Monday.com workflow.</p></div></header>'+
  '<div class="frt-exec-manual">'+items.map(([title,detail])=>'<article><h3>'+
    escape(title)+'</h3><p>'+escape(detail)+'</p></article>').join('')+'</div>'+
  '<p class="frt-lifecycle-note">The operational source of truth remains APSYNTRA CRM and its existing server-authorized FRT actions. The Monday.com Board SDK, storage keys and board IDs are reference material only, not application integrations.</p></section>';
}
export function renderFRTFinanceReadOnly({
 result=null,busy=false,detailResult=null,detailBusy=false,selectedRequestId=null,
 statusFilter='all',view='tracker',searchQuery='',filingStatus='all',
 dateFrom='',dateTo='',page=0
}={}){
 const selectedView=['tracker','executive','opex','manual'].includes(view)?view:'tracker';
 let html='<section class="frt-ref" aria-label="Fund Released Tracker application">'+
  '<header class="frt-ref-company"><div class="frt-ref-company-identity"><span class="frt-ref-icon" aria-hidden="true">'+lucideSvgMarkup('building',{size:18})+'</span>'+
  '<div><strong>Select Your Company</strong><small>Operating company for new requests, metrics and documents</small></div></div>';
 if(result?.status==='PASS'&&result.companies?.length){
  html+='<div class="frt-ref-company-switch" role="group" aria-label="Select authorized FRT company">'+
   result.companies.map(c=>'<button type="button" class="frt-ref-company-choice '+
    (c.code===result.companyCode?'is-active':'')+'" data-action="frt-finance-company" data-code="'+
    escape(c.code)+'" title="'+escape(c.name)+'" '+(busy?'disabled':'')+'>'+escape(c.code)+
    (c.code===result.companyCode?' <span aria-hidden="true">'+lucideSvgMarkup('check',{size:12})+'</span>':'')+'</button>').join('')+'</div>';
 }
 if(result?.status==='PASS'&&result.companyCode){
  html+='<button type="button" class="frt-ref-company-profile" data-action="frt-company-profile-open" data-code="'+
   escape(result.companyCode)+'">Company Profile</button>';
 }
 html+='</header><nav class="frt-ref-nav" aria-label="Fund Tracker sections">'+
  [['tracker',lucideSvgMarkup('list-checks',{size:14})+' &nbsp; Fund Tracker'],['executive',lucideSvgMarkup('layout-dashboard',{size:14})+' &nbsp; Executive Dashboard'],
   ['opex',lucideSvgMarkup('chart-no-axes-column-increasing',{size:14})+' &nbsp; OPEX Analytics'],['manual',lucideSvgMarkup('file-text',{size:14})+' &nbsp; User Manual']].map(([key,label])=>
    '<button type="button" class="frt-ref-nav-button '+
    (selectedView===key?'frt-ref-nav-active':'')+'" data-action="frt-finance-view" data-view="'+key+'"'+
    (selectedView===key?' aria-current="page"':'')+'>'+label+'</button>').join('')+
  '</nav>';
 if(busy)return html+'<div class="frt-ref-loading" role="status">Loading verified financial requests…</div></section>';
 if(!result)return html+'<div class="frt-ref-loading">Select this view to read your authorized financial requests.</div></section>';
 if(result.status!=='PASS'){
  const reason=/^[A-Z0-9_]{1,65}$/.test(result.reason||'')?result.reason:'FRT_ACCESS_NOT_VERIFIED';
  return html+'<div class="frt-ref-loading" role="status">FRT finance data is unavailable: '+
   escape(reason)+'. No records or permissions were changed.</div></section>';
 }
 if(!result.companies?.length)return html+'<div class="frt-ref-loading">No FRT companies configured for this workspace.</div></section>';
 const summary=result.summary||{};
 const unified=result.register!==undefined;
 const registerAvailable=result.register?.status==='PASS';
 const rows=unified?(registerAvailable?result.register.requests:[]):
  (Array.isArray(result.requests)?result.requests:[]);
 const statuses=[...new Set(rows.map(r=>r.status))].sort();
 const allowedGroups=['pending','in_progress','completed'];
 const filter=statusFilter==='all'||allowedGroups.includes(statusFilter)||
  (typeof statusFilter==='string'&&/^[A-Z][A-Z0-9_]{0,69}$/.test(statusFilter))?statusFilter:'all';
 const filingFilter=['all','FILED','NOT_FILED'].includes(filingStatus)?filingStatus:'all';
 const from=validDateFilter(dateFrom)?dateFrom:'';
 const to=validDateFilter(dateTo)?dateTo:'';
 const filteredRows=rows.filter(row=>
  matchesStatusFilter(row,filter)&&
  (filingFilter==='all'||row.filingStatus===filingFilter)&&
  (!from||(validDateFilter(row.dateNeeded)&&row.dateNeeded>=from))&&
  (!to||(validDateFilter(row.dateNeeded)&&row.dateNeeded<=to)));
 const pageSize=25;
 const pageCount=Math.max(1,Math.ceil(filteredRows.length/pageSize));
 const currentPage=Number.isSafeInteger(page)&&page>=0?Math.min(page,pageCount-1):0;
 const shown=filteredRows.slice(currentPage*pageSize,(currentPage+1)*pageSize);
 const selectedCompany=result.companies.find(c=>c.code===result.companyCode);
 if(selectedView==='executive')return html+renderFRTExecutiveDashboard(result)+'</section>';
 if(selectedView==='opex')return html+renderFRTOpexAnalytics(result)+'</section>';
 if(selectedView==='manual')return html+renderFRTManual(result)+'</section>';
 const statusOptions=[
  ['all','All statuses'],['pending','Pending approval'],['in_progress','In progress'],['completed','Completed'],
  ...statuses.map(status=>[status,status]),
  ...(filter!=='all'&&!allowedGroups.includes(filter)&&!statuses.includes(filter)?[[filter,filter]]:[])
 ];
 const uniqueStatusOptions=[...new Map(statusOptions.map(option=>[option[0],option])).values()];
 html+='<div class="frt-ref-hero"><div class="frt-ref-hero-title"><span class="frt-ref-icon" aria-hidden="true">'+lucideSvgMarkup('building',{size:18})+'</span>'+
  '<div><h2>Fund Release Tracker</h2><p>Complete workflow from request to liquidation</p></div></div>'+
  '<div class="frt-ref-toolbar" role="group" aria-label="Fund Tracker actions"><span class="frt-ref-pill" title="Signed FRT company">'+lucideSvgMarkup('building',{size:14})+' '+
  escape(result.companyCode)+'</span><span class="frt-ref-company-name">'+escape(selectedCompany?.name||'')+'</span>'+
  '<button class="frt-ref-action is-primary" type="button" data-action="frt-ui-dialog" data-frt-section="new" title="Create an authorized fund request">'+lucideSvgMarkup('plus',{size:14})+' New Fund Request</button>'+
  '<button class="frt-ref-action" type="button" disabled title="Bulk fund-request import is not connected">'+lucideSvgMarkup('arrow-up',{size:14})+' Bulk Import</button>'+
  '<button class="frt-ref-action" type="button" data-action="frt-ui-dialog" data-frt-section="activity" title="View the activity-log panel">'+lucideSvgMarkup('activity',{size:14})+' Activity Log</button>'+
  '<button class="frt-ref-action" type="button" data-action="frt-ui-dialog" data-frt-section="notifications" title="View request notifications and liquidation reminders">'+lucideSvgMarkup('bell',{size:14})+' Notifications</button>'+
  '<button class="frt-ref-action" type="button" data-action="frt-ui-dialog" data-frt-section="archive" title="View the archive-storage panel">'+lucideSvgMarkup('archive',{size:14})+' Archive Storage</button>'+
  '<button class="frt-ref-action" type="button" disabled title="Domain export is not connected in this phase">'+lucideSvgMarkup('download',{size:14})+' Export</button>'+
  '<button class="frt-ref-action frt-ref-refresh" type="button" data-action="frt-finance-refresh" '+
   (busy?'disabled':'')+' aria-label="Refresh Fund Released Tracker">'+lucideSvgMarkup('refresh-cw',{size:14})+' Refresh</button></div></div>';
 html+='<div class="frt-ref-deadlines" role="status"><span class="frt-ref-warning" aria-hidden="true">'+lucideSvgMarkup('triangle-alert',{size:16})+'</span>'+
  '<div><strong>Pending Liquidation</strong><small>'+escape(result.companyCode)+' · Bank-linked aging is shown only when signed company aggregates are available</small></div>'+
  '<b>'+count(summary.pending_liquidation_count)+' pending</b></div>'+renderFRTLiquidationAging(result);
 const metrics=[
  ['Total Requests','total_requests','violet',lucideSvgMarkup('list-checks',{size:16}),'all'],
  ['Completed','completed','teal',lucideSvgMarkup('circle-check',{size:16}),'completed'],
  ['In Progress','in_progress','orange',lucideSvgMarkup('clock',{size:16}),'in_progress'],
  ['Pending Approval','pending','rose',lucideSvgMarkup('triangle-alert',{size:16}),'pending']
 ];
 html+='<p class="frt-lifecycle-note">Company-specific metrics: '+escape(result.companyCode)+' · Status shortcuts filter the request register below.</p><div class="frt-ref-metrics">'+metrics.map(([label,key,tone,icon,status])=>
  '<button type="button" class="frt-ref-metric frt-ref-metric-button frt-ref-'+tone+
   (filter===status&&status!=='all'?' is-selected':'')+'" data-action="frt-finance-filter-status" data-status="'+status+
   '" aria-pressed="'+String(filter===status)+'"><span class="frt-ref-metric-copy"><span>'+label+
   '</span><strong>'+count(summary[key])+'</strong></span>'+
   '<span class="frt-ref-metric-icon" aria-hidden="true">'+icon+'</span></button>').join('')+'</div>';
 html+='<div class="frt-ref-analytics"><section class="frt-ref-chart"><header><strong>Status Distribution</strong>'+
  '<small>Verified domain status counts · select a status to open its requests</small></header>'+chartDonut(summary)+
  '<div class="frt-ref-legend"><button type="button" data-action="frt-finance-filter-status" data-status="completed"><i class="frt-ref-dot is-complete"></i>Completed</button>'+
  '<button type="button" data-action="frt-finance-filter-status" data-status="in_progress"><i class="frt-ref-dot is-progress"></i>In progress</button>'+
  '<button type="button" data-action="frt-finance-filter-status" data-status="pending"><i class="frt-ref-dot is-pending"></i>Pending approval</button></div></section>'+
  '<section class="frt-ref-chart"><header><strong>Request Overview</strong><small>Status comparison</small></header>'+chartBars(summary)+'</section></div>';
 html+='<section class="frt-ref-table-card"><header class="frt-ref-table-heading"><div><h3>Fund Requests</h3><small>'+
  (unified?(registerAvailable?'All sister companies · '+filteredRows.length+
    ' match the current filters · '+rows.length+' requests loaded':
    'All-company register unavailable — refresh to retry'):
    count(summary.total_requests)+' requests in '+escape(result.companyCode)+' · '+filteredRows.length+
    ' match the current filters · '+rows.length+' recent requests loaded')+'</small></div><span class="frt-ref-role">'+
  escape(result.role)+'</span></header>'+
  (registerAvailable&&result.register.limitedCompanies.length?'<p class="frt-lifecycle-note" role="status">Reached the '+count(result.register.visibleLimitPerCompany)+'-request retrieval limit for '+escape(result.register.limitedCompanies.join(', '))+'. Additional requests may exist; refine the search.</p>':'')+
  '<form class="frt-ref-filters" data-frt-search-form>'+
  '<label for="frt-request-search">Search</label><input id="frt-request-search" name="search" type="search" maxlength="120" '+
   'value="'+escape(searchQuery)+'" placeholder="Request or voucher">'+
  '<label for="frt-status-filter">Status</label><select id="frt-status-filter" name="status" aria-label="Filter FRT requests by status">'+
   uniqueStatusOptions.map(([value,label])=>'<option value="'+escape(value)+'"'+(filter===value?' selected':'')+'>'+
    escape(label==='all'||allowedGroups.includes(value)?label:friendlyStatus(label))+'</option>').join('')+
  '</select><label for="frt-filing-filter">Filing</label><select id="frt-filing-filter" name="filing">'+
   '<option value="all"'+(filingFilter==='all'?' selected':'')+'>All filing states</option>'+
   '<option value="FILED"'+(filingFilter==='FILED'?' selected':'')+'>Filed</option>'+
   '<option value="NOT_FILED"'+(filingFilter==='NOT_FILED'?' selected':'')+'>Not Filed</option></select>'+
  '<label for="frt-date-from">Needed from</label><input id="frt-date-from" name="from" type="date" value="'+escape(from)+'">'+
  '<label for="frt-date-to">Needed to</label><input id="frt-date-to" name="to" type="date" value="'+escape(to)+'">'+
  '<button class="frt-ref-action is-primary" type="submit">Apply filters</button>'+
  '<button class="frt-ref-action" type="button" data-action="frt-finance-filter-reset">Clear</button>'+
  '<span>Only the existing signed request projection is searchable. Amounts and requester identities remain outside this projection.</span></form>'+
  '<div class="frt-ref-table-scroll"><table class="frt-ref-table"><thead><tr><th>Request Name</th>'+ (unified?'<th>Company</th>':'') +'<th>Amount</th><th>Voucher</th><th>Status</th>'+
  '<th>Liquidation</th><th>BPI BizLink</th><th>Date</th><th>Requestor</th><th>Actions</th></tr></thead><tbody>';
 html+=shown.map(r=>{
  const canEdit=editRoles.has(result.role)&&typeof r.requestId==='string';
  const requestId=escape(r.requestId||'');
  const companyCell=unified?'<td title="'+escape(r.companyName)+'">'+escape(r.companyCode)+'</td>':'';
  if(unified&&r.companyCode!==result.companyCode){
   return '<tr><td class="frt-ref-request-name"><button type="button" class="frt-ref-request-open" data-action="frt-finance-detail" data-request-id="'+
    requestId+'" '+(detailBusy?'disabled':'')+'>'+escape(r.title)+'</button></td>'+companyCell+
    '<td class="frt-ref-private">—</td><td class="frt-ref-voucher">'+escape(r.voucher)+
    '</td><td><span class="frt-ref-status is-'+statusTone(r.status)+'">'+escape(friendlyStatus(r.status))+
    '</span></td><td>—</td><td>'+(r.filingStatus==='FILED'?lucideSvgMarkup('check',{size:12})+' Filed':'Not Filed')+'</td><td>'+escape(r.dateNeeded)+
    '</td><td class="frt-ref-private">—</td><td><button type="button" class="frt-ref-action" data-action="frt-finance-detail" data-request-id="'+
    requestId+'" '+(detailBusy?'disabled':'')+'>Open in '+escape(r.companyCode)+'</button></td></tr>';
  }
  return '<tr><td class="frt-ref-request-name"><button type="button" class="frt-ref-request-open" data-action="frt-finance-detail" data-request-id="'+
   requestId+'" '+(detailBusy?'disabled':'')+'>'+escape(r.title)+'</button></td>'+companyCell+'<td class="frt-ref-private">—</td>'+
   '<td class="frt-ref-voucher">'+escape(r.voucher)+'</td><td><span class="frt-ref-status is-'+statusTone(r.status)+'">'+
   escape(friendlyStatus(r.status))+'</span></td><td>—</td><td><button type="button" class="frt-ref-filing '+(r.filingStatus==='FILED'?'is-filed':'is-unfiled')+'" data-action="frt-filing-toggle" data-request-id="'+requestId+'" title="Click to update filing status">'+(r.filingStatus==='FILED'?lucideSvgMarkup('check',{size:12})+' Filed':'Not Filed')+'</button></td>'+
   '<td>'+escape(r.dateNeeded)+'</td><td class="frt-ref-private">—</td><td><div class="frt-ref-row-actions">'+
   (typeof r.requestId==='string'?'<button type="button" title="Discussion" aria-label="Discussion for '+escape(r.title)+'" data-action="frt-ui-dialog" data-frt-section="discussion" data-request-id="'+requestId+'">'+lucideSvgMarkup('messages-square',{size:14})+'</button>':'')+
   (typeof r.requestId==='string'?'<button type="button" title="View request details" aria-label="View '+escape(r.title)+
    ' details" data-action="frt-finance-detail" data-request-id="'+requestId+'" '+(detailBusy?'disabled':'')+'>'+lucideSvgMarkup('file-text',{size:14})+'</button>':'')+
   (canEdit?'<button type="button" title="Edit date" data-action="frt-date-edit" data-request-id="'+requestId+'">'+lucideSvgMarkup('calendar-days',{size:14})+'</button>'+
    '<button type="button" title="Correct payee before approval" data-action="frt-payee-correct" data-request-id="'+requestId+'" '+
     (r.status==='PENDING_APPROVAL'?'':'disabled')+'>'+lucideSvgMarkup('pencil',{size:14})+'</button>'+
    '<button type="button" title="Assign person" data-action="frt-person-edit" data-request-id="'+requestId+'">'+lucideSvgMarkup('user',{size:14})+'</button>':'')+
   '<details class="frt-ref-more"><summary aria-label="Request actions">'+lucideSvgMarkup('ellipsis-vertical',{size:16})+'</summary><div class="frt-ref-more-menu">'+
   (typeof r.requestId==='string'?'<button type="button" data-action="frt-finance-detail" data-request-id="'+requestId+'">View Details</button>':'')+
   '<button type="button" disabled title="Requires a verified repeat-request contract">Repeat This Request</button>'+
   '<button type="button" disabled title="Requires a verified edit-request contract">Edit Request</button>'+
   '<button type="button" disabled title="Financial records cannot be deleted using an unverified contract">Delete Request</button></div></details></div></td></tr>';
 }).join('')||'<tr><td colspan="'+(unified?10:9)+'" class="frt-ref-empty">'+
   (unified?(registerAvailable?'No requests found across sister companies for the current filters.':'All-company request retrieval is unavailable. Refresh to retry.'):'No requests found for the current company and filters.')+'</td></tr>';
 html+='</tbody></table></div><footer class="frt-ref-table-footer">'+
  '<div>Showing '+(filteredRows.length?currentPage*pageSize+1:0)+'–'+Math.min((currentPage+1)*pageSize,filteredRows.length)+
  ' of '+filteredRows.length+' matching requests. '+(unified?'Open a request in its originating company to use existing row actions. ':'')+
  'Request actions, comments and audit history use existing signed backend contracts. General request-file attachment upload remains a separate workflow.</div>'+
  '<nav class="frt-ref-pagination" aria-label="Fund request pages">'+
  '<button type="button" class="frt-ref-action" data-action="frt-finance-page" data-page="'+Math.max(0,currentPage-1)+'" '+
   (currentPage===0?'disabled':'')+'>Previous</button><span>Page '+(currentPage+1)+' of '+pageCount+'</span>'+
  '<button type="button" class="frt-ref-action" data-action="frt-finance-page" data-page="'+Math.min(pageCount-1,currentPage+1)+'" '+
   (currentPage>=pageCount-1?'disabled':'')+'>Next</button></nav></footer></section>';
 if(detailBusy){
  html+='<div class="panel frt-request-details"><div class="panel-body" role="status">Retrieving signed FRT request details…</div></div>';
 }else if(detailResult?.status==='PASS'&&detailResult.detail){
  const d=detailResult.detail;
  const bank=detailResult.bankRelease;
  const bankInfo=bank?.recorded?
   '<p class="frt-lifecycle-note"><strong>'+escape(describeFRTBankExecution(bank))+
   '</strong> · Bank-executed: '+escape(bank.executedAt)+
   ' · Due (72h): '+escape(bank.deadlineAt)+
   ' · Bank: '+escape(bank.bankName)+
   ' · Recorded evidence, not independently bank-verified.</p>':
   '<p class="frt-lifecycle-note">'+escape(detailResult.bankReleaseError||
    'No recorded bank execution; liquidation due date unavailable.')+'</p>';
  const bankAction=bank&&!bank.recorded&&bank.eligible&&
   editRoles.has(result.role)?
   '<button type="button" class="secondary" data-action="frt-bank-record" data-request-id="'+
    escape(selectedRequestId)+'">Record actual bank execution</button>':'';
  html+='<section class="panel frt-request-details" data-frt-detail-root aria-label="FRT request details"><div class="panel-header"><h3>Request details</h3>'+
   '<div class="frt-request-detail-actions">'+
   '<button type="button" class="secondary" data-action="frt-ui-dialog" data-frt-section="discussion" data-request-id="'+escape(selectedRequestId)+'">Comments &amp; Updates</button>'+
   '<button type="button" class="secondary" data-action="frt-ui-dialog" data-frt-section="activity">Activity Log</button>'+
   '<button type="button" class="secondary" data-action="frt-voucher-open" data-request-id="'+escape(selectedRequestId)+'">Disbursement Voucher</button>'+
   (d.financeApproved&&!d.closed&&d.liquidationStatus!=='APPROVED'&&d.status!=='REJECTED'?
    '<button type="button" class="secondary" data-action="frt-liquidation-open" data-request-id="'+escape(selectedRequestId)+'">Liquidation</button>':'')+
   '<button type="button" class="secondary" data-action="frt-finance-detail-close">Close details</button></div></div>'+
   '<div class="panel-body">'+renderFRTWorkflowTimeline(d)+'<h3>Bank execution information</h3>'+bankInfo+bankAction+
   '<div class="settings-grid">'+
   [['Voucher',d.voucher],['Request',d.title],['Date needed',d.dateNeeded],
    ['Request status',d.status],['Liquidation status',d.liquidationStatus],
    ['Finance approved',d.financeApproved?'Yes':'No'],
    ['GM verified',d.transferConfirmed?'Yes':'No'],
    ['Request closed',d.closed?'Yes':'No']].map(([label,value])=>
     '<div class="settings-detail"><label>'+escape(label)+'</label><strong>'+escape(value)+'</strong></div>'
    ).join('')+'</div><h3>Financial workflow contract</h3>'+
    '<p class="muted">Informational role-and-state assessment only. Candidate does not mean the server has authorized execution. '+
    'Every actual operation requires the existing FRT backend permission, session and lifecycle checks. '+
    'Choose a candidate action to review its consequences and explicitly confirm it. '+
    'The server determines whether it is permitted.</p>'+
    '<div class="table-scroll"><table class="board-table"><thead>'+
    '<tr><th>Existing backend action</th><th>Role and request state</th><th>Execution authority</th></tr>'+
    '</thead><tbody>'+d.workflow.map(w=>'<tr><td>'+escape(w.label)+'</td><td>'+
      (w.candidate?'Candidate — requires server authorization':'Not eligible by role/state')+
      '</td><td>'+(w.candidate&&frtActionSpec(w.code)&&selectedRequestId?
       '<button type="button" class="secondary" data-action="frt-finance-action" data-request-id="'+
        escape(selectedRequestId)+'" data-frt-action="'+escape(w.code)+'">Review '+escape(w.label)+'</button>':
       'Unavailable for this request')+'</td></tr>').join('')+
    '</tbody></table></div></div></section>';
 }else if(detailResult?.status==='BLOCKED'){
  const reason=/^[A-Z0-9_]{1,70}$/.test(detailResult.reason||'')?detailResult.reason:'FRT_DETAIL_NOT_VERIFIED';
  html+='<div class="panel frt-request-details"><div class="panel-body"><div class="note">Request details unavailable: '+
   escape(reason)+'. No request was modified.</div></div></div>';
 }
 return html+'</section>';
}
