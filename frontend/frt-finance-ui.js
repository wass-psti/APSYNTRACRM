import {frtLiquidationPanel} from './frt-inline-liquidation.js';
import {FUND_TRACKER_NAV} from './fund-tracker-application.js';
import {frtFinanceRole,projectFundTrackerRegistry,statusTone,friendlyStatus,registryStatusLabel,registryStatusTone,frtReferenceActions,registryAmountLabel,registryLiquidationLabel,registryLiquidationTone,registryDateLabel,registryAgeDays} from './apps/FundTracker/registry-model.js?v=cp-frt-wizard-navigation-03a-20261217';
import {lucideMarkup} from './lucide-icons.js';
import {frtRoleDisplayLabel} from './frt-role-choices.js';
import {renderFRTComments,renderFRTActivityEvents} from './frt-collaboration-ui.js?v=cp-frt-wizard-navigation-03a-20261217';
import {projectFRTWorkflowProgress} from './frt-workflow-progress.js';
import {projectFRTApprovalStage} from './apps/FundTracker/approval-stage.js';
import {renderFRTArchive} from './frt-archive-ui.js?v=cp-frt-wizard-navigation-03a-20261217';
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
const chartSlices=summary=>[[summary?.pending||0,'is-pending','Pending Approval'],[summary?.completed||0,'is-done','Done'],[summary?.in_progress||0,'is-working','Working on it']];
const donutPoint=(angle,radius)=>{const radians=(angle-90)*Math.PI/180;return [(120+radius*Math.cos(radians)).toFixed(2),(120+radius*Math.sin(radians)).toFixed(2)];};
function chartDonut(summary){
 const slices=chartSlices(summary),total=slices.reduce((sum,[value])=>sum+value,0);
 let start=0;
 const arcs=slices.filter(([value])=>value>0).map(([value,tone])=>{
  const span=360*value/total,end=start+span,large=span>180?1:0,middle=donutPoint(start+span/2,84);
  const shape=span>=359.9?'<circle cx="120" cy="120" r="84" fill="none" stroke-width="42" class="frt-chart-ring '+tone+'"/>':
   '<path class="frt-chart-slice '+tone+'" d="M'+donutPoint(start,105).join(' ')+'A105 105 0 '+large+' 1 '+donutPoint(end,105).join(' ')+'L'+donutPoint(end,63).join(' ')+'A63 63 0 '+large+' 0 '+donutPoint(start,63).join(' ')+'Z"/>';
  start=end;
  return shape+(span>=14?'<text x="'+middle[0]+'" y="'+(Number(middle[1])+4)+'" text-anchor="middle">'+value+'</text>':'');
 }).join('');
 return '<svg class="frt-ref-donut is-pastel" viewBox="0 0 240 240" role="img" aria-label="Request distribution: '+
  (summary?.completed||0)+' completed, '+(summary?.in_progress||0)+' in progress, '+(summary?.pending||0)+' pending approval">'+
  (arcs||'<circle cx="120" cy="120" r="84" fill="none" stroke-width="42" class="frt-chart-empty"/>')+'</svg>';
}
function chartBars(summary){
 const slices=chartSlices(summary),maximum=Math.max(1,...slices.map(([value])=>value));
 const raw=maximum/6,power=10**Math.floor(Math.log10(raw));
 const nice=[1,2,2.5,5,10].map(factor=>factor*power).find(candidate=>candidate>=raw)||raw;
 const step=nice<1?1:nice,ticks=nice<1?maximum:Math.max(1,Math.ceil(maximum/step)),max=step*ticks;
 return '<svg viewBox="0 0 600 240" class="frt-ref-bars" role="img" aria-label="Request status comparison: '+
  (summary?.completed||0)+' completed, '+(summary?.in_progress||0)+' in progress, '+(summary?.pending||0)+' pending approval">'+
  Array.from({length:ticks+1},(_,index)=>{const y=210-190*index/ticks;
   return '<line x1="36" x2="594" y1="'+y+'" y2="'+y+'" class="frt-chart-grid"/><text x="28" y="'+(y+4)+'" text-anchor="end">'+index*step+'</text>';}).join('')+
  '<line x1="36" x2="36" y1="20" y2="210" class="frt-chart-axis"/>'+
  slices.map(([value,,label],index)=>{const x=70+index*180,height=190*value/max;
   return '<rect x="'+x+'" y="'+(210-height)+'" width="126" height="'+height+'" rx="4" class="frt-chart-bar"><title>'+label+': '+value+'</title></rect><text x="'+(x+63)+'" y="230" text-anchor="middle">'+label+'</text>';}).join('')+'</svg>';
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
  '<p>'+escape(result.companyCode)+' · 72 hours after recorded bank execution</p></div></header>';
 if(result.agingStatus!=='PASS'||!aging)
  return '<section class="frt-exec-panel frt-exec-aging frt-exec-aging-unavailable" aria-label="Liquidation aging">'+
   heading+'<p class="frt-exec-aging-empty" role="status">Liquidation aging is unavailable right now. Refresh to try again.</p></section>';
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
  '.</strong> Deadlines use the bank execution recorded by Finance, not a bank confirmation. Releases without a recorded execution have no deadline yet.</p></section>';
}
function renderFRTExecutiveDashboard(result){
 const summary=result.summary||{},analytics=result.analytics;
 const metrics=[
  ['Requested',analytics?formatAmount(analytics.requestedTotal):'—',
   analytics?'Total requested across active company records':'Signed aggregate data unavailable','violet','wallet'],
  ['Spent',analytics?formatAmount(analytics.spentTotal):'—',
   analytics?'Submitted liquidation totals for this company':'Signed aggregate data unavailable','teal','circle-check'],
  ['Budget Utilization','—','No authoritative company budget source is present in the current FRT schema','blue','chart-no-axes-column'],
  ['Pending Liquidation',count(summary.pending_liquidation_count),'Verified company-scoped request count','rose','clock']
 ];
 return '<section class="frt-exec-dashboard" aria-label="Executive Dashboard for '+escape(result.companyCode)+'">'+
  '<header class="frt-exec-heading"><div><span class="frt-exec-eyebrow">'+escape(result.companyCode)+' / FINANCIAL OVERVIEW</span>'+
  '<h2>Executive Dashboard</h2><p>Company-scoped fund request performance and workflow health.</p></div>'+
  '<span class="frt-exec-source">Signed company aggregates</span></header>'+
  '<div class="frt-exec-kpis">'+metrics.map(([label,value,note,tone,icon])=>
   '<article class="frt-exec-kpi frt-exec-'+tone+'"><div><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div>'+
   '<i aria-hidden="true">'+frtReferenceIcon(icon)+'</i></article>').join('')+'</div>'+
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
 const writeButton=canWrite?'<button type="button" class="frt-ic-primary-action" data-action="frt-ic-new-obligation">＋ New Intercompany Entry</button>':
  '<span class="frt-ic-readonly-note">Read-only FRT access</span>';
 return '<section id="frt-intercompany-ledger" class="frt-opex-ic frt-ic-dashboard" aria-label="Risk-Aware Intercompany Matrix">'+
  '<header class="frt-ic-heading"><div><h3>Risk-Aware IC Matrix</h3>'+
   '<p>Bilateral exposure monitor · '+snapshot.companies.map(c=>escape(c.code)).join(' · ')+
   ' · As of '+escape(snapshot.asOfDate)+'</p></div><div class="frt-ic-heading-actions">'+
   '<span class="frt-ic-balanced">✓ Internally balanced</span>'+writeButton+'</div></header>'+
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
  ['Total Requested',analytics?formatAmount(analytics.requestedTotal):'—','Active, non-archived requests','wallet'],
  ['Submitted Liquidation',analytics?formatAmount(analytics.spentTotal):'—','Latest saved liquidation submissions','circle-check'],
  ['Budget Used','—','Company budget source not connected','chart-no-axes-column'],
  ['Pending Liquidations',count(summary.pending_liquidation_count),'Verified company-scoped request count','clock']
 ];
 const panel=(title,description,content,extra='')=>
  '<section class="frt-exec-panel '+extra+'"><header><div><h3>'+escape(title)+
  '</h3><p>'+escape(description)+'</p></div></header>'+content+'</section>';
 return '<section class="frt-exec-dashboard frt-opex-dashboard" aria-label="OPEX Analytics for '+escape(result.companyCode)+'">'+
  '<header class="frt-opex-toolbar"><div><h2>OPEX Analytics</h2><small>FINANCIAL COMMAND CENTER · '+escape(result.companyCode)+'</small></div>'+
   '<div class="frt-opex-toolbar-actions"><span class="frt-exec-source">Signed company aggregates · Last six months</span>'+
   '<button type="button" class="frt-ref-action" data-action="frt-finance-ledger">'+frtReferenceIcon('list')+'Open Intercompany Ledger</button></div></header>'+
  '<div class="frt-exec-kpis">'+metrics.map(([label,value,note,icon])=>
   '<article class="frt-exec-kpi"><div><span>'+escape(label)+'</span><strong>'+value+
   '</strong><small>'+escape(note)+'</small></div><i aria-hidden="true">'+frtReferenceIcon(icon)+'</i></article>').join('')+'</div>'+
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
function frtReferenceIcon(name,ellipsis=false){
 return '<svg class="aps-action-icon frt-reference-icon'+(ellipsis?' aps-ellipsis-icon':'')+
  '" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
}
function renderFRTReferenceActions(row,role,detailBusy){
 const actions=frtReferenceActions(row,role,detailBusy);
 const button=(item,quick=false)=>'<button type="button" class="frt-reference-action'+
  (item.tone?' is-'+item.tone:'')+'"'+(item.action?' data-action="'+escape(item.action)+'" data-request-id="'+escape(row.requestId)+'"':'')+
  (item.section?' data-frt-section="'+escape(item.section)+'"':'')+
  ' title="'+escape(item.title||item.label)+'" aria-label="'+escape(item.ariaLabel||item.label)+'"'+(item.disabled?' disabled':'')+'>'+
  (quick?frtReferenceIcon(item.icon):'<span class="frt-reference-menu-label">'+frtReferenceIcon(item.icon)+'<span>'+escape(item.label)+'</span></span>')+'</button>';
 return '<div class="frt-ref-row-actions">'+actions.quick.map(item=>button(item,true)).join('')+
  '<details class="frt-ref-more"><summary aria-label="Request actions">'+frtReferenceIcon('ellipsis-vertical',true)+'</summary>'+
  '<div class="frt-ref-more-menu">'+actions.menu.map(item=>button(item)).join('')+'</div></details></div>';
}
function renderFRTWorkflowTimeline(detail){
 const stages=projectFRTWorkflowProgress(detail);
 if(!stages)return '';
 const labels=['Submitted','Finance Review','GM Transfer','Liquidation','Closed'];
 const icons=['circle-check','clock','send','file-text','archive'];
 const active=stages.some(stage=>stage.state==='stopped')?-1:
  stages.findIndex(stage=>['pending','in-progress','attention'].includes(stage.state));
 return '<section class="frt-lifecycle frt-reference-lifecycle" aria-label="Signed fund request lifecycle"><ol>'+
  stages.map((stage,index)=>'<li class="frt-lifecycle-'+escape(stage.state)+(index===active?' is-current':'')+
   '" title="'+escape(stage.title+': '+stage.detail)+'"'+(index===active?' aria-current="step"':'')+
   '><span class="frt-reference-step-icon">'+frtReferenceIcon(icons[index])+'</span><strong>'+labels[index]+'</strong></li>').join('')+
  '</ol></section>';
}
function frtDetailButton(label,action,requestId,icon='',extra='',primary=false){
 return '<button type="button" class="'+(primary?'primary frt-reference-primary':'secondary')+'" data-action="'+action+'"'+
  (requestId?' data-request-id="'+escape(requestId)+'"':'')+extra+'>'+
  (icon?frtReferenceIcon(icon):'')+escape(label)+'</button>';
}
function frtDetailCard(title,subtitle,icon,body,extra=''){
 return '<section class="frt-reference-card '+extra+'"><header class="frt-reference-card-head"><span class="frt-reference-card-icon">'+
  frtReferenceIcon(icon)+'</span><div><h3>'+escape(title)+'</h3><p>'+escape(subtitle)+'</p></div></header>'+
  '<div class="frt-reference-card-body">'+body+'</div></section>';
}
function frtDetailShell({header,body,footer}){
 return '<div class="frt-detail-backdrop" aria-hidden="true"></div>'+
  '<section class="panel frt-request-details frt-reference-detail" data-frt-detail-root role="dialog" aria-modal="true" aria-labelledby="frt-reference-title">'+
  '<div class="panel-header frt-reference-detail-head"><div class="frt-reference-detail-title"><div><h2 id="frt-reference-title">Fund Request Details</h2>'+
  header+'</div><button type="button" class="frt-reference-close" data-action="frt-finance-detail-close" aria-label="Close request details">'+frtReferenceIcon('x')+'</button></div></div>'+
  '<div class="panel-body frt-reference-detail-body" tabindex="0">'+body+'</div>'+
  '<footer class="frt-reference-detail-footer">'+footer+frtDetailButton('Close','frt-finance-detail-close','')+'</footer></section>';
}
function renderFRTReferenceDetail(result,detailResult,selectedRequestId){
 const d=detailResult.detail,bank=detailResult.bankRelease,metadata=detailResult.presentation;
 const collab=detailResult.collaboration||{},actor=collab.actor||{};
 const id=escape(selectedRequestId);
 const onBehalfOf=metadata?.onBehalfOf??((result.register?.requests||result.requests||[]).find(row=>row.requestId===selectedRequestId)?.onBehalfOf||'');
 const approvalStage=projectFRTApprovalStage(d,bank);
 const approvalLabels={pending_finance_approval:'Pending Finance Approval',pending_gm_approval:'Pending GM Approval',approved_for_release:'Approved for Release',released:'Released',closed:'Closed',blocked:'Stuck',rejected:'Rejected'};
 const status=approvalLabels[approvalStage]||'Approval stage unavailable';
 const tone=approvalStage==='released'?'DONE':approvalStage==='closed'?'CLOSED':approvalStage==='rejected'?'REJECTED':approvalStage==='blocked'?'BLOCKED':approvalStage==='pending_finance_approval'?'PENDING_APPROVAL':'IN_PROGRESS';
 const header='<span class="frt-reference-status is-'+statusTone(tone)+'" data-frt-approval-stage="'+escape(approvalStage||'unknown')+'">'+escape(status)+'</span>'+
  '<p class="frt-reference-detail-subtitle">'+escape(d.title)+'</p>'+
  '<p class="frt-detail-context">'+escape(detailResult.companyCode||result.companyCode)+' · '+escape(d.voucher||'—')+'</p>';
 const overview='<div class="frt-detail-overview"><h3>Request progress</h3>'+renderFRTWorkflowTimeline(d)+
  (metadata?.categories?.length?'<div class="frt-reference-categories">'+metadata.categories.map(category=>'<span>'+escape(category)+'</span>').join('')+'</div>':'')+'</div>';
 const field=(label,value,icon,tone='')=>'<div class="frt-reference-field '+tone+'"><span>'+escape(label)+'</span><strong>'+
  frtReferenceIcon(icon)+escape(value||'—')+'</strong></div>';
 const correction=editRoles.has(result.role)?'<div class="frt-reference-controls">'+
  frtDetailButton('Edit date','frt-date-edit',selectedRequestId,'calendar')+
  frtDetailButton('Correct payee','frt-payee-correct',selectedRequestId,'square-pen',d.status==='PENDING_APPROVAL'?'':' disabled')+
  frtDetailButton('Assign person','frt-person-edit',selectedRequestId,'user')+'</div>':'';
 const balance=d.liquidationBalance;
 const balanceLabel=balance?(balance.remainingAmount.startsWith('-')?'Excess':balance.remainingAmount==='0.00'?'Balanced':'To Return'):'';
 const balanceValue=balance?balance.remainingAmount.replace(/^-/,''):'';
 const balanceTone=balance?(balance.remainingAmount==='0.00'?'is-green':'is-orange'):'';
 const balanceFields=balance?
  field('Original request','₱'+balance.requestedAmount,'wallet')+
  field('Cumulative submitted','₱'+balance.cumulativeSpentAmount,'receipt')+
  field(balanceLabel,'₱'+balanceValue,'calculator',balanceTone)+
  field('Submission history',String(balance.submissionCount),'history'):'';
 const info='<div class="frt-reference-info-grid">'+
  field('Requestor',metadata?.requestor||'Unresolved requestor','user','is-blue')+
  (onBehalfOf?field('On Behalf Of',onBehalfOf,'user'):'')+
  field('Date Needed',d.dateNeeded,'calendar','is-purple')+
  field('Fund Source Account',metadata?.fundSource,'building-2','is-green is-wide')+
  field('Voucher',d.voucher,'file-text')+field('Liquidation status',friendlyStatus(d.liquidationStatus),'receipt')+balanceFields+'</div>'+
  (metadata?'':'<p class="frt-lifecycle-note">Requestor, fund source and expense categories are unavailable from the signed voucher projection.</p>')+correction;
 const finance=d.workflow.find(item=>item.code==='approve'&&item.candidate);
 const financeCard=finance&&approvalStage==='pending_finance_approval'?frtDetailCard('Finance Approval Required',(d.gmApprovalRequired===false?'Review and authorize this fund request for release':'Review and endorse this fund request to GM'),'circle-check','<div data-frt-approval-card><label for="frt-finance-remarks">Approval Notes</label><textarea id="frt-finance-remarks" data-frt-approval-remarks maxlength="500"></textarea>'+frtDetailButton(d.gmApprovalRequired===false?'Approve Fund Request':'Approve & Endorse to GM','frt-finance-action',selectedRequestId,'circle-check',' data-frt-action="approve"',true)+'</div>'):'';
 const gm=d.workflow.find(item=>item.code==='transfer'&&item.candidate);
 const bankInfo=bank?.recorded?
  '<p class="frt-lifecycle-note"><strong>'+escape(describeFRTBankExecution(bank))+'</strong> · Bank-executed: '+escape(bank.executedAt)+
  ' · Due (72h): '+escape(bank.deadlineAt)+(bank.confirmationDetails!=null?' · Transfer details: '+escape(bank.confirmationDetails):' · Bank: '+escape(bank.bankName))+' · Recorded evidence, not independently bank-verified.</p>':
  '<p class="frt-lifecycle-note">'+escape(detailResult.bankReleaseError||'No recorded bank execution; liquidation due date unavailable.')+'</p>';
 const bankAction=bank&&!bank.recorded&&bank.eligible&&['FINANCE_MANAGER','FINANCE_APPROVER'].includes(result.role)?
  '<label for="frt-transfer-details">Transfer Confirmation Details</label><textarea id="frt-transfer-details" rows="5" placeholder="Enter transfer confirmation details."></textarea>'+frtDetailButton('Confirm Fund Transfer','frt-bank-record',selectedRequestId,'receipt','',true):'';
 const financeReleaseNote=['approved_for_release','released','closed'].includes(approvalStage)?'Release authorized by Finance. GM approval is not required.':'GM approval is not required for this request.';
 const gmControls=d.gmApprovalRequired===false?
  '<p class="frt-lifecycle-note" data-frt-finance-release-note>'+escape(financeReleaseNote)+'</p>':
  '<div data-frt-gm-card>'+
  '<label for="frt-gm-remarks">GM Approval Notes</label><textarea id="frt-gm-remarks" data-frt-approval-remarks maxlength="500"'+(gm?'':' disabled')+'></textarea>'+
  '<button type="button" class="primary frt-reference-primary"'+
  (gm?' data-action="frt-finance-action" data-request-id="'+id+'" data-frt-action="transfer"':' disabled')+'>'+frtReferenceIcon('send')+'Approve for Release</button></div>';
 const transfer=gmControls+
  '<p class="frt-lifecycle-note">'+(d.gmApprovalRequired===false?'Finance authorization is not proof of bank transfer.':'GM verification is not proof of bank transfer.')+' The liquidation deadline is calculated only from separately recorded bank-execution evidence.</p>'+
  '<h4>Bank execution information</h4>'+bankInfo+bankAction;
 const actions='<details class="frt-reference-workflow"><summary>Other financial workflow actions</summary><p class="muted">Financial workflow contract: informational role-and-state assessment only. The server determines whether execution is permitted.</p>'+
  '<div class="table-scroll"><table class="board-table"><thead><tr><th>Existing backend action</th><th>Role and request state</th><th>Execution authority</th></tr></thead><tbody>'+
  d.workflow.map(w=>'<tr><td>'+escape(w.label)+'</td><td>'+(w.candidate?'Candidate — requires server authorization':'Not eligible by role/state')+
   '</td><td>'+(w.candidate&&frtActionSpec(w.code)&&selectedRequestId?
    (w.code==='transfer'?'Use Fund Release & Transfer above':frtDetailButton('Review '+w.label,'frt-finance-action',selectedRequestId,'',' data-frt-action="'+escape(w.code)+'"')):
    'Unavailable for this request')+'</td></tr>').join('')+'</tbody></table></div></details>';
 const audit=collab.audit;
 const timeline='<section class="frt-reference-card frt-reference-activity"><h3>Activity Timeline</h3><div data-frt-detail-audit>'+
  (audit?renderFRTActivityEvents(audit.events,audit.requests,actor):'<p class="frt-collab-empty">Activity history unavailable. Reopen the request or open Activity Log to retry.</p>')+
  (audit?.hasMore?'<p class="frt-lifecycle-note">Showing the latest '+audit.events.length+' events. Open Activity Log for additional pages.</p>':'')+'</div>'+
  frtDetailButton('Open Activity Log','frt-ui-dialog',selectedRequestId,'activity',' data-frt-section="activity"')+'</section>';
 const discussion='<section class="frt-reference-card frt-reference-comments" aria-label="Request discussion"><div data-frt-detail-comments>'+
  (Array.isArray(collab.comments)?renderFRTComments(collab.comments,actor):'<p class="frt-collab-empty">Discussion unavailable. Open Comments &amp; Updates to retry.</p>')+
  '</div></section>';
 const composer='<form data-frt-detail-comment data-request-id="'+id+'"><label class="sr-only" for="frt-detail-comment-body">Add comment</label>'+
  '<textarea id="frt-detail-comment-body" name="body" maxlength="4000" required placeholder="Type your comment here..."></textarea>'+
  '<div class="frt-reference-controls"><button type="button" class="secondary" data-frt-mention-toggle title="Insert a workspace member name in the comment">'+frtReferenceIcon('at-sign')+'Mention User</button>'+
  frtDetailButton('Attach Files','frt-ui-dialog',selectedRequestId,'paperclip',' data-frt-section="attachment-upload"'+
   (Number.isSafeInteger(result.attachmentCounts?.[selectedRequestId])?'':' disabled'))+'</div>'+
  '<div data-frt-mention-options hidden></div>'+
  '<p class="frt-collab-status" data-frt-detail-comment-status role="status" aria-live="polite"></p>'+
  '<button type="submit" class="primary frt-reference-primary" disabled>'+frtReferenceIcon('send')+'Post Comment</button></form>';
 const controls='<div class="frt-request-detail-actions frt-reference-controls">'+
  frtDetailButton('Comments & Updates','frt-ui-dialog',selectedRequestId,'message-square',' data-frt-section="discussion"')+
  frtDetailButton('Disbursement Voucher','frt-voucher-open',selectedRequestId,'file-text')+
  '</div>';
 const liquidationPanel=frtLiquidationPanel(d,bank);
 const liquidation=liquidationPanel?'<section class="frt-reference-card frt-inline-liquidation-card'+(liquidationPanel.overdue?' is-overdue':'')+'">'+
  '<div class="frt-inline-liquidation-notice">'+frtReferenceIcon('receipt')+'<div><h3>'+escape(liquidationPanel.title)+'</h3><p>'+escape(liquidationPanel.message)+'</p>'+
  (liquidationPanel.days!==null?'<small>Days since transfer: '+escape(liquidationPanel.days)+' / 3</small>':'')+'</div></div>'+
  '<div class="frt-inline-liquidation-entry"><div><h4>Complete Liquidation</h4><p>Record expenses and supporting receipts for Finance review.</p></div>'+
  frtDetailButton('Submit Liquidation','frt-liquidation-open',selectedRequestId,'receipt','',true)+'</div>'+
  '<div data-frt-inline-liquidation-host data-request-id="'+id+'" hidden></div></section>':'';

 return frtDetailShell({header,body:
  overview+'<div data-frt-detail-navigation hidden></div><div class="frt-detail-grid">'+
  '<div class="frt-detail-column"><div data-frt-detail-section="information">'+
  frtDetailCard('Fund Request Information','Complete request details and metadata','file-text',info)+liquidation+'</div>'+
  '<div data-frt-detail-section="transfer">'+'<div data-frt-approval-island data-gm-approval-required="'+(d.gmApprovalRequired!==false)+'" data-request-id="'+id+'">'+financeCard+frtDetailCard('Fund Release & Transfer','Confirm fund release and transfer details','send',transfer,'frt-reference-transfer')+'</div>'+
  actions+controls+'</div></div><div class="frt-detail-column">'+
  '<div data-frt-detail-section="activity">'+timeline+'</div>'+
  '<div data-frt-detail-section="discussion">'+discussion+frtDetailCard('Add Comment','Discuss this fund request with your team','message-square',composer)+'</div></div></div>',
  footer:frtDetailButton('Export Audit Trail','frt-detail-audit-export',selectedRequestId,'file-text',
   audit?.events?.length?' title="Export the displayed request audit events"':' disabled')});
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
 dateFrom='',dateTo='',page=0,onRegistryModel=null,archived=false,registerCompany='',archive=null,requestorId='',perspective='global',
 overdueIds=[],updatedAt=0,archiveCount=null,bannerHidden=false,opexRefreshPaused=null
}={}){
 const selectedView=FUND_TRACKER_NAV.some(([id])=>id===view)?view:'tracker';
 let html='<section class="frt-ref" aria-label="Fund Released Tracker application">'+
  '<header class="frt-ref-company" data-frt-company-banner'+(bannerHidden&&result?.status==='PASS'?' hidden':'')+'><div class="frt-ref-company-identity"><span class="frt-ref-icon" aria-hidden="true">'+frtReferenceIcon('building-2')+'</span>'+
  '<div><strong>Select Your Company</strong><small>Logo &amp; details for vouchers and PDFs</small></div></div>';
 if(result?.status==='PASS'&&result.companies?.length){
  const order=['WAO','WASS','PSTI'],rank=code=>order.indexOf(code)<0?order.length:order.indexOf(code);
  html+='<div class="frt-ref-company-tools">'+(result.companyCode?'<button type="button" class="frt-ref-company-profile" data-action="frt-company-profile-open" data-code="'+
   escape(result.companyCode)+'" aria-label="Manage company profiles for WAO, WASS and PSTI" title="Manage Companies">'+frtReferenceIcon('settings')+'<span>Manage Companies</span></button>':'')+
   '<div class="frt-ref-company-switch" role="group" aria-label="Select authorized FRT company">'+
   [...result.companies].sort((x,y)=>rank(x.code)-rank(y.code)).map(c=>'<button type="button" class="frt-ref-company-choice '+
    (c.code===result.companyCode?'is-active':'')+'" data-action="frt-finance-company" data-code="'+
    escape(c.code)+'" title="'+escape(c.name)+'" aria-label="Select '+escape(c.code)+' company, '+escape(c.short_name||c.name)+'" aria-pressed="'+String(c.code===result.companyCode)+'" '+(busy?'disabled':'')+'>'+escape(c.code)+
    (c.code===result.companyCode?frtReferenceIcon('circle-check'):'')+'</button>').join('')+'</div>'+
   '<button type="button" class="frt-ref-company-hide" data-action="frt-company-banner" data-visible="false" aria-label="Hide company banner" title="Hide banner">'+frtReferenceIcon('x')+'</button></div>';
 }
 html+='</header><nav class="frt-ref-nav" aria-label="Fund Tracker sections">'+
  FUND_TRACKER_NAV.map(([key,label,icon])=>
    '<button type="button" class="frt-ref-nav-button '+
    (selectedView===key?'frt-ref-nav-active':'')+'" data-action="frt-finance-view" data-view="'+key+'"'+
    (selectedView===key?' aria-current="page"':'')+'>'+frtReferenceIcon(icon)+label+'</button>').join('')+
  '</nav>';
 if(busy)return html+'<div class="frt-ref-loading" role="status">Loading verified financial requests…</div></section>';
 if(!result)return html+'<div class="frt-ref-loading">Select this view to read your authorized financial requests.</div></section>';
 if(result.status!=='PASS'){
  const reason=/^[A-Z0-9_]{1,65}$/.test(result.reason||'')?result.reason:'FRT_ACCESS_NOT_VERIFIED';
  return html+'<div class="frt-ref-loading" role="status">FRT finance data is unavailable: '+
   escape(reason)+'. No records or permissions were changed.</div></section>';
 }
 if(!result.companies?.length)return html+'<div class="frt-ref-loading">No FRT companies configured for this workspace.</div></section>';
 const model=projectFundTrackerRegistry({result,statusFilter,filingStatus,dateFrom,dateTo,page,archived,registerCompany,archive,requestorId,perspective,overdueIds,updatedAt,archiveCount});
 const {summary,unified,registerAvailable,registerComplete,rows,allowedGroups,filter,filingFilter,
  from,to,filteredRows,pageSize,pageCount,currentPage,shown,selectedCompany,uniqueStatusOptions}=model;
 // Controls remain outside the replaceable React/Solid chart host. All
 // three render paths use the same state and delegated action.
 if(selectedView==='opex'&&typeof opexRefreshPaused==='boolean'){
  const timestamp=Number.isFinite(updatedAt)&&updatedAt>0
   ?new Date(updatedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'}):'Not yet verified';
  html+='<div class="frt-ref-toolbar" data-frt-opex-refresh role="group" aria-label="OPEX refresh controls">'+
   '<button type="button" class="frt-ref-action" data-action="frt-opex-refresh-toggle" aria-label="Pause OPEX automatic refresh" aria-pressed="'+String(opexRefreshPaused)+'" title="'+(opexRefreshPaused?'Resume':'Pause')+' automatic OPEX refresh">'+
   frtReferenceIcon('refresh-cw')+'<span data-frt-opex-refresh-label>Auto-refresh: '+(opexRefreshPaused?'Paused':'Active')+'</span></button>'+
   '<span class="frt-exec-source" data-frt-opex-last-updated role="status">Last updated: '+escape(timestamp)+'</span>'+
   '<button type="button" class="frt-ref-action frt-ref-refresh" data-action="frt-finance-refresh" aria-label="Refresh OPEX financial data">'+frtReferenceIcon('refresh-cw')+'Refresh now</button></div>';
 }
 const solidBridge=typeof onRegistryModel==='function'&&['tracker','manual','executive','opex'].includes(selectedView);
 if(solidBridge){
  onRegistryModel({result,model,busy,detailBusy,searchQuery,detailResult,selectedRequestId,view:selectedView});
  html+='<div data-frt-solid-host>';
 }
 if(selectedView==='executive'){
  html+=renderFRTExecutiveDashboard(result);
  if(solidBridge)html+='</div>';
  return html+'</section>';
 }
 if(selectedView==='opex'){
  html+=renderFRTOpexAnalytics(result);
  if(solidBridge)html+='</div>';
  return html+'</section>';
 }
 if(selectedView==='manual'){
  html+=renderFRTManual(result);
  if(solidBridge)html+='</div>';
  return html+'</section>';
 }
 const aging=result.agingStatus==='PASS'?result.aging:null;
 const overdue=Number.isSafeInteger(aging?.overdue)?aging.overdue:0;
 const dueSoon=Number.isSafeInteger(aging?.due_soon)?aging.due_soon:0;
 const pendingLiquidation=Number.isSafeInteger(summary?.pending_liquidation_count)?summary.pending_liquidation_count:0;
 const attention=overdue>0||dueSoon>0||pendingLiquidation>0;
 if(attention)
  html+='<div class="frt-alert-banner '+(overdue?'is-overdue':dueSoon?'is-due-soon':'is-pending')+'" role="'+(overdue?'alert':'status')+'"><span class="frt-alert-icon" aria-hidden="true">'+frtReferenceIcon('triangle-alert')+'</span><div><strong>Liquidation Deadlines</strong><small>'+([pendingLiquidation?pendingLiquidation+' transferred '+(pendingLiquidation===1?'item':'items')+' awaiting liquidation':'',dueSoon?dueSoon+' due within 24 hours':''].filter(Boolean).join(' · ')||overdue+' overdue')+' · '+escape(result.companyCode)+'</small></div><b class="frt-alert-count">'+(overdue?overdue+' overdue':dueSoon?dueSoon+' due soon':pendingLiquidation+' pending')+'</b></div>';
 // Register-only conveniences (company menu, filter toggle, sorting, copy, CSV
 // export) belong to the Solid view; this fallback keeps every signed action.
 const tool=(icon,label,attributes,{text=true,extra=''}={})=>'<button class="frt-ref-action'+extra+'" type="button" '+attributes+'>'+frtReferenceIcon(icon)+(text?label:'')+'</button>';
 const unavailable=busy||!result.requests?.length?' disabled':'';
 html+='<div class="frt-ref-hero"><div class="frt-ref-hero-title"><span class="frt-ref-icon" aria-hidden="true">'+frtReferenceIcon('file-text')+'</span>'+
  '<div><h2>Fund Release Tracker</h2><p>Complete workflow from request to liquidation</p></div></div>'+
  '<div class="frt-ref-toolbar" role="group" aria-label="Fund Tracker actions">'+
  tool('bell','','data-action="frt-ui-dialog" data-frt-section="notifications" aria-label="Notifications" title="Notifications"',{text:false,extra:' is-icon'})+
  tool('plus','New Fund Request','data-action="frt-ui-dialog" data-frt-section="new" title="Create an authorized fund request"',{extra:' is-primary'})+
  tool('upload','Bulk Import','data-action="frt-bulk-import"'+(frtFinanceRole(result.role)&&!busy?' title="Create requests from a CSV file"':' disabled title="Only Finance or an administrator can import requests"'))+
  tool('activity','','data-action="frt-ui-dialog" data-frt-section="activity" aria-label="Activity Log" title="View the activity-log panel"',{text:false,extra:' is-icon is-wide'})+
  '<button class="frt-ref-action is-icon is-wide" type="button" data-action="frt-ui-dialog" data-frt-section="archive" aria-label="Archive Storage" title="Open archived requests">'+frtReferenceIcon('archive')+
   (model.archiveCount>0?'<span class="frt-ref-badge" aria-hidden="true">'+model.archiveCount+'</span>':'')+'</button>'+
  tool('refresh-cw','','data-action="frt-finance-refresh" '+(busy?'disabled ':'')+'aria-label="Refresh Fund Released Tracker" title="Refresh"',{text:false,extra:' frt-ref-refresh'})+'</div></div>';
 const field=(id,label,control,extra='')=>'<div class="frt-ui-field'+extra+'"><label for="'+id+'">'+label+'</label>'+control+'</div>';
 html+='<div class="frt-filter-panel"><form class="frt-ref-filters frt-ui-filters" data-frt-search-form>'+
  (model.archived?'':field('frt-request-search','Search','<input id="frt-request-search" name="search" type="search" maxlength="120" value="'+escape(searchQuery)+'" placeholder="Request, voucher or requestor">',' is-search'))+
  field('frt-register-list','Show','<select id="frt-register-list" name="list"><option value="active">Active requests</option><option value="archived"'+(model.archived?' selected':'')+'>Archived requests</option></select>')+
  field('frt-register-company','Company','<select id="frt-register-company" name="in"><option value="">All companies</option>'+
   model.companies.map(c=>'<option value="'+escape(c.code)+'"'+(model.companyFilter===c.code?' selected':'')+'>'+escape(c.code)+'</option>').join('')+'</select>')+
  (model.archived?'':
   field('frt-requestor-filter','Requestor','<select id="frt-requestor-filter" name="requestor"'+(!model.exactFacets?' disabled':'')+'><option value="">All requestors</option>'+
    model.requestorOptions.map(item=>'<option value="'+escape(item.id)+'"'+(model.requestorId===item.id?' selected':'')+'>'+escape((item.name||'Unresolved requestor')+' ('+item.count+')')+'</option>').join('')+'</select>')+
   field('frt-perspective-filter','Intercompany Perspective','<select id="frt-perspective-filter" name="perspective"'+(!model.exactFacets?' disabled':'')+'>'+
    [['global','Global'],['lending','Lending · '+result.companyCode],['borrowing','Borrowing · '+result.companyCode]].map(([key,label])=>'<option value="'+key+'"'+(model.perspective===key?' selected':'')+'>'+escape(label)+'</option>').join('')+'</select>')+
   field('frt-status-filter','Status','<select id="frt-status-filter" name="status" aria-label="Filter FRT requests by status">'+
    uniqueStatusOptions.map(([value,label])=>'<option value="'+escape(value)+'"'+(filter===value?' selected':'')+'>'+
     escape(label==='all'||allowedGroups.includes(value)||value!==value.toUpperCase()?label:friendlyStatus(label))+'</option>').join('')+'</select>')+
   field('frt-filing-filter','BPI BizLink','<select id="frt-filing-filter" name="filing">'+
    '<option value="all"'+(filingFilter==='all'?' selected':'')+'>All filing states</option>'+
    '<option value="FILED"'+(filingFilter==='FILED'?' selected':'')+'>Filed</option>'+
    '<option value="NOT_FILED"'+(filingFilter==='NOT_FILED'?' selected':'')+'>Not Filed</option></select>')+
   field('frt-date-from','Needed from','<input id="frt-date-from" name="from" type="date" value="'+escape(from)+'">')+
   field('frt-date-to','Needed to','<input id="frt-date-to" name="to" type="date" value="'+escape(to)+'">'))+
  '<div class="frt-ui-filter-actions"><button class="frt-ref-action" type="button" data-action="frt-finance-filter-reset">Clear</button>'+
  '<button class="frt-ref-action is-primary" type="submit">'+frtReferenceIcon('filter')+'Apply filters</button></div></form></div>';
 const wholePesos=value=>{
  if(formatAmount(value)==='—')return '';
  return '₱'+((amountCents(value)+50n)/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',');
 };
 const amountFor=status=>wholePesos({all:result.totals?.requested||result.analytics?.requestedTotal,completed:result.totals?.completed,in_progress:result.totals?.inProgress,BLOCKED:result.totals?.blockedCount?result.totals.blocked:''}[status]);
 const metrics=[
  ['Total Requests',model.exactFacets?model.exactMatchCount:model.facetUnavailable?null:summary.total_requests,'violet','trending-up','all'],
  ['Approved',summary.completed,'teal','circle-check','completed'],
  ['In Progress',summary.in_progress,'orange','clock','in_progress'],
  ['Blocked',model.blocked,'rose','circle-x','BLOCKED']
 ];
 html+='<div class="frt-ref-metrics">'+metrics.map(([label,value,tone,icon,status])=>
  '<button type="button" class="frt-ref-metric frt-ref-metric-button frt-ref-'+tone+
   (filter===status&&status!=='all'?' is-selected':'')+'" data-action="frt-finance-filter-status" data-status="'+status+
   '" aria-pressed="'+String(filter===status)+'" title="'+escape(status==='all'&&model.exactFacets?'Verified matching requests in the current register filters':status==='BLOCKED'&&model.blockedPartial?'Counted from the most recent requests loaded for '+result.companyCode:label+' for '+result.companyCode)+
   '"><span class="frt-ref-metric-copy"><span>'+label+'</span><strong'+(status==='all'&&model.exactFacets?' data-frt-filtered-total':'')+'>'+count(value)+'</strong>'+(status==='all'&&model.exactFacets?'<small>Matching register'+(amountFor(status)?' · '+escape(result.companyCode)+' total (unfiltered): '+amountFor(status):'')+'</small>':(amountFor(status)?'<small>'+amountFor(status)+'</small>':''))+'</span>'+
   '<span class="frt-ref-metric-icon" aria-hidden="true">'+frtReferenceIcon(icon)+'</span></button>').join('')+'</div>';
 html+='<div class="frt-ref-analytics"><section class="frt-ref-chart"><header><strong>Status Distribution</strong>'+
  '<small>Breakdown by approval status · '+escape(result.companyCode)+'</small></header>'+chartDonut(summary)+
  '<div class="frt-ref-legend"><button type="button" data-action="frt-finance-filter-status" data-status="pending"><i class="frt-ref-dot is-pending"></i>Pending Approval</button>'+
  '<button type="button" data-action="frt-finance-filter-status" data-status="completed"><i class="frt-ref-dot is-complete"></i>Done</button>'+
  '<button type="button" data-action="frt-finance-filter-status" data-status="in_progress"><i class="frt-ref-dot is-progress"></i>Working on it</button></div></section>'+
  '<section class="frt-ref-chart"><header><strong>Request Overview</strong><small>Status comparison · '+escape(result.companyCode)+'</small></header>'+chartBars(summary)+'</section></div>';
 const found=model.archived?(model.archive?.requests?.length||0)+' archived requests':
  unified&&!registerAvailable?'Requests unavailable — refresh to retry':(model.matchingLabel||filteredRows.length+(filteredRows.length===1?' request found':' requests found'));
 html+='<section class="frt-ref-table-card"><header class="frt-ref-table-heading"><div><h3>'+(model.archived?'Archived Fund Requests':'Fund Requests')+'</h3><p><span>'+found+'</span>'+
  (model.updated?'<small>Updated '+model.updated+'</small>':'')+'</p></div><div class="frt-ref-table-tools">'+
  (model.archived?'':tool('circle-check','Bulk Approval','data-action="frt-bulk-approve" title="Review selected approvals"'+unavailable)+
   tool('clipboard-list','Batch Liquidate','data-action="frt-batch-liquidate" title="Select eligible requests and submit liquidation sequentially"'+unavailable))+
  '<span class="frt-ref-role">'+escape(frtRoleDisplayLabel(result.role))+'</span></div></header>';
 if(model.archived){
  const saved=model.archive||{busy:false,error:'',loaded:false,requests:[]};
  html+='<div class="frt-register-archive" data-frt-register-archive>'+
   (saved.busy&&!saved.loaded?'<p class="frt-ref-loading" role="status">Loading archived requests…</p>':
    renderFRTArchive({requests:saved.requests||[],error:saved.error||'',companyCode:model.companyFilter||'All companies',
     canRestore:saved.requests.some(row=>row.amount!==undefined)?frtFinanceRole(result.role):result.role==='GENERAL_MANAGER',showCompany:!model.companyFilter}))+'</div></section>';
 }else{
   html+=(registerAvailable&&!registerComplete&&!result.register.canLoadMore?'<p class="frt-lifecycle-note" role="status">Complete pagination is unavailable for '+escape(result.register?.limitedCompanies?.join(', ')||result.companyCode)+'. Showing the legacy bounded result; the register is not marked complete.</p>':'')+
   '<div class="frt-ref-table-scroll" role="region" tabindex="0" aria-label="Fund requests table"><table class="frt-ref-table"><thead><tr><th class="frt-ref-select"></th><th>Request Name</th><th class="frt-ref-amount">Amount</th><th>Voucher</th><th>Status</th>'+
   '<th>Liquidation</th><th>BPI BizLink</th><th>Date</th><th>Requestor</th><th>Actions</th></tr></thead><tbody>';
  html+=shown.map(r=>{
   const requestId=escape(r.requestId||''),late=model.overdueIds.includes(r.requestId),liquidation=registryLiquidationLabel(r),age=registryAgeDays(r.dateNeeded),filed=r.filingStatus==='FILED';
   return '<tr class="'+(late?'is-overdue':'')+'" data-frt-origin-company="'+escape(r.companyCode||result.companyCode)+'">'+
    '<td class="frt-ref-select"><input type="checkbox" name="frt-select" data-frt-select data-request-id="'+requestId+'" aria-label="Select '+escape(r.title)+'"></td>'+
    '<td class="frt-ref-request-name" title="'+escape(r.companyName||'')+'"><div>'+(late?'<span class="frt-ref-overdue-mark" aria-hidden="true">'+frtReferenceIcon('triangle-alert')+'</span>':'')+
    '<button type="button" class="frt-ref-request-open" data-action="frt-finance-detail" data-request-id="'+requestId+'" '+(detailBusy?'disabled':'')+'>'+escape(r.title)+'</button></div></td>'+
    '<td class="frt-ref-amount">'+registryAmountLabel(r,result.role)+'</td><td class="frt-ref-voucher"><span>'+escape(r.voucher)+'</span></td>'+
    '<td><span class="frt-ref-pills"><span class="frt-ref-status is-'+registryStatusTone(r)+'">'+escape(registryStatusLabel(r))+'</span>'+(late?'<span class="frt-ref-overdue">Overdue</span>':'')+'</span></td>'+
    '<td>'+(liquidation==='—'?'<span class="frt-ref-none">—</span>':'<span class="frt-ref-liquidation is-'+registryLiquidationTone(r)+'">'+liquidation+'</span>')+'</td>'+
    '<td><button type="button" class="frt-ref-filing '+(filed?'is-filed':'is-unfiled')+'" data-action="frt-filing-toggle" data-request-id="'+requestId+'" title="Click to update filing status">'+(filed?frtReferenceIcon('square-check')+'Filed':'Not Filed')+'</button></td>'+
    '<td class="frt-ref-date"><span>'+registryDateLabel(r.dateNeeded)+'</span>'+(age>0?'<small class="'+(age>=14?'is-late':'')+'">'+age+'d ago</small>':'')+'</td>'+
    '<td class="frt-ref-requestor">'+escape(r.requestor||'Unresolved requestor')+(r.onBehalfOf?'<small>For '+escape(r.onBehalfOf)+'</small>':'')+'</td><td>'+renderFRTReferenceActions(r,result.role,detailBusy)+'</td></tr>';
  }).join('')||'<tr><td colspan="10" class="frt-ref-empty">'+(unified&&!registerAvailable?'Requests could not be loaded. Refresh to retry.':'No requests match the current filters.')+'</td></tr>';
  html+='</tbody></table></div>'+(registerAvailable&&result.register.canLoadMore?'<div class="frt-ref-load-more"><button type="button" class="frt-ref-action" data-action="frt-register-more"'+(busy?' disabled':'')+'>Load More</button><span>'+result.register.requests.length+' of '+result.register.matching+' loaded</span></div>':'')+'<footer class="frt-ref-table-footer">'+
   '<div>Showing '+(filteredRows.length?currentPage*pageSize+1:0)+'–'+Math.min((currentPage+1)*pageSize,filteredRows.length)+' of '+(model.exactMatchCount??filteredRows.length)+(model.exactMatchCount!==null&&model.exactMatchCount>filteredRows.length?' (load more for remaining matches)':'')+'</div>'+
   '<nav class="frt-ref-pagination" aria-label="Fund request pages">'+
   '<button type="button" class="frt-ref-action" data-action="frt-finance-page" data-page="'+Math.max(0,currentPage-1)+'" '+
    (currentPage===0?'disabled':'')+'>Previous</button><span>Page '+(currentPage+1)+' of '+pageCount+'</span>'+
   '<button type="button" class="frt-ref-action" data-action="frt-finance-page" data-page="'+Math.min(pageCount-1,currentPage+1)+'" '+
    (currentPage>=pageCount-1?'disabled':'')+'>Next</button></nav></footer></section>';
 }
 if(detailBusy){
  html+=frtDetailShell({header:'',body:'<p role="status">Retrieving signed FRT request details…</p>',footer:''});
 }else if(detailResult?.status==='PASS'&&detailResult.detail){
  html+=renderFRTReferenceDetail(result,detailResult,selectedRequestId);
 }else if(detailResult?.status==='BLOCKED'){
  const reason=/^[A-Z0-9_]{1,70}$/.test(detailResult.reason||'')?detailResult.reason:'FRT_DETAIL_NOT_VERIFIED';
  html+=frtDetailShell({header:'',body:'<p role="alert">Request details unavailable: '+escape(reason)+'. No request was modified.</p>',footer:''});
 }

 if(solidBridge)html+='</div>';
 return html+'</section>';
}

/** Presentation-only review; payloadMarkup comes from the existing escaped native field renderer. */
export function renderFRTActionReview({label,title,voucher,status,payloadMarkup='',note='This changes a financial request, and cannot be treated as a cosmetic board status.'}){
 const field=(name,value)=>'<div class="frt-action-review-card"><span>'+escape(name)+'</span><strong>'+escape(value||'—')+'</strong></div>';
 return '<div class="frt-action-review"><div class="frt-action-review-heading"><i aria-hidden="true">'+frtReferenceIcon('clipboard-list')+'</i><div><h3>'+escape(label)+'</h3><p>Review the selected request before confirming.</p></div></div>'+
  field('Fund request',title)+field('Voucher',voucher)+field('Current request status',friendlyStatus(status))+
  '<div class="frt-action-review-fields">'+payloadMarkup+'</div>'+
  '<p class="note">'+escape(note)+'</p></div>';
}
