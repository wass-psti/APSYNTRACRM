import {createElement as h,Fragment} from 'react';
import {AppIcon} from '../../../../react/ui/AppIcon.tsx';
import {Button} from '../../../../react/ui/Button.tsx';
import {Bell} from 'lucide-react';

const count=value=>Number.isSafeInteger(value)&&value>=0?String(value):'—';
const button=(label,props={})=>h('button',{type:'button',...props},label);
const icon=(className,name)=>h('span',{className,'aria-hidden':true},h(AppIcon,{name}));
const colors=['var(--frt-ui-complete, #16845b)','var(--frt-ui-progress, #2563eb)','var(--frt-ui-pending, #b45309)'];
const actionButton=(label,name,props={})=>h(Button,{type:'button',size:'sm',variant:props.className?.includes('is-primary')?'default':'outline',...props},
 name==='bell'?h(Bell,{size:18,strokeWidth:1.8,'aria-hidden':true,focusable:false}):h(AppIcon,{name}),label);
const valuesFor=summary=>[summary?.completed||0,summary?.in_progress||0,summary?.pending||0];

function Distribution({summary}){
 const values=valuesFor(summary);
 const total=Math.max(values.reduce((a,b)=>a+b,0),summary?.total_requests||0,1);
 let offset=0;
 const arcs=values.map((value,i)=>{
  const span=Math.max(0,Math.min(100,Number(100*value/total)||0));
  const arc=h('circle',{key:i,cx:60,cy:60,r:43,fill:'none',stroke:colors[i],
   strokeWidth:18,strokeDasharray:span.toFixed(2)+' '+(100-span).toFixed(2),
   strokeDashoffset:(-offset).toFixed(2),pathLength:100,transform:'rotate(-90 60 60)'});
  offset+=span;
  return arc;
 });
 return h('svg',{className:'frt-ref-donut',viewBox:'0 0 120 120',role:'img',
  'aria-label':'Request distribution: '+values[0]+' completed, '+values[1]+' in progress, '+values[2]+' pending approval'},
  h('circle',{cx:60,cy:60,r:43,fill:'none',stroke:'var(--ref-line, #e7ebf2)',strokeWidth:18}),arcs,
  h('text',{x:60,y:64,textAnchor:'middle',className:'frt-ref-donut-center'},count(summary?.total_requests)));
}

function Comparison({summary}){
 const values=valuesFor(summary),max=Math.max(1,...values);
 const bars=values.map((value,i)=>{
  const x=58+i*105,height=Math.round(111*value/max);
  return h(Fragment,{key:i},h('rect',{x,y:144-height,width:64,height,rx:5,fill:colors[i]}),
   h('text',{x:x+32,y:137-height,textAnchor:'middle',className:'frt-ref-chart-number'},value));
 });
 return h('svg',{viewBox:'0 0 370 182',className:'frt-ref-bars',role:'img',
  'aria-label':'Request status comparison: '+values[0]+' completed, '+values[1]+' in progress, '+values[2]+' pending approval'},
  h('path',{d:'M38 30H360 M38 58H360 M38 86H360 M38 114H360 M38 144H360',stroke:'var(--ref-line, #e9edf4)',fill:'none'}),bars,
  ['Completed','In progress','Pending'].map((label,i)=>h('text',{key:label,x:90+i*105,y:165,textAnchor:'middle'},label)));
}

// CP-FRT-REGISTER-43: alerts first, where users see them on arrival.
function AlertBanner({result,summary}){
 const aging=result.agingStatus==='PASS'?result.aging:null;
 const overdue=Number.isSafeInteger(aging?.overdue)?aging.overdue:0;
 const dueSoon=Number.isSafeInteger(aging?.due_soon)?aging.due_soon:0;
 const pending=Number.isSafeInteger(summary?.pending_liquidation_count)?summary.pending_liquidation_count:0;
 if(!overdue&&!dueSoon&&!pending)return null;
 const tone=overdue?'is-overdue':dueSoon?'is-due-soon':'is-pending';
 const parts=[overdue?overdue+' overdue':null,dueSoon?dueSoon+' due within 24 hours':null,pending?pending+' awaiting liquidation':null].filter(Boolean);
 return h('div',{className:'frt-alert-banner '+tone,role:overdue?'alert':'status'},
  icon('frt-alert-icon','alert'),
  h('div',null,h('strong',null,'Liquidation deadlines'),h('small',null,result.companyCode+' · '+parts.join(' · '))),
  h('b',{className:'frt-alert-count'},overdue?overdue+' overdue':pending+' pending'));
}

function LiquidationAging({result}){
 const aging=result.aging,available=result.agingStatus==='PASS'&&!!aging;
 return h('section',{className:'frt-exec-panel frt-exec-aging'+(available?'':' frt-exec-aging-unavailable'),'aria-label':'Liquidation aging'},
  h('header',null,h('div',null,h('h3',null,'Liquidation aging'),h('p',null,'Signed '+result.companyCode+' aggregate · 72 hours after recorded bank execution'))),
  available?h(Fragment,null,h('div',{className:'frt-exec-aging-grid',role:'list'},
   [['Awaiting bank execution',aging.awaiting_bank_execution,'is-awaiting'],['Due after 24 hours',aging.on_track,'is-on-track'],
    ['Due within 24 hours',aging.due_soon,'is-due-soon'],['Overdue',aging.overdue,'is-overdue'],['Liquidation approved',aging.completed,'is-approved']]
    .map(([label,value,tone])=>h('article',{key:label,className:'frt-exec-aging-card '+tone,role:'listitem'},
     h('span',{className:'frt-exec-aging-label'},label),h('strong',{className:'frt-exec-aging-value'},count(value))))),
   h('p',{className:'frt-exec-aging-disclosure'},h('strong',null,'Pending: '+count(aging.pending_total)+'.'),
    ' Bank execution reflects staff-entered evidence, not bank API confirmation. Unrecorded disbursements have no computed deadline. Approved liquidation is excluded from overdue totals.')):
   h('p',{className:'frt-exec-aging-empty',role:'status'},'Signed company aging is unavailable; no overdue totals are inferred from GM verification.'));
}

export function FundTrackerOverview({result,model,busy}){
 const {summary,filter,selectedCompany}=model;
 const actions=[
  ['New Fund Request','plus','new','Create an authorized fund request',' is-primary'],
  ['Bulk Approval','circle-check',null,'Review selected approvals','','frt-bulk-approve'],
  ['Batch Liquidate','clipboard-list',null,'Select eligible requests and submit liquidation sequentially','','frt-batch-liquidate'],
  ['Bulk Import','upload',null,'Bulk fund-request import is not connected',''],
  ['Activity Log','activity','activity','View the activity-log panel',''],
  ['Export','download',null,'Domain export is not connected in this phase','']
 ];
 const metrics=[['Total Requests','total_requests','violet','clipboard-list','all'],['Completed','completed','teal','check-circle','completed'],
  ['In Progress','in_progress','orange','clock','in_progress'],['Pending Approval','pending','rose','alert','pending']];
 return h(Fragment,null,
  h(AlertBanner,{result,summary}),
  h('div',{className:'frt-ref-hero'},h('div',{className:'frt-ref-hero-title'},icon('frt-ref-icon','wallet'),
   h('div',null,h('h2',null,'Fund Release Tracker'),h('p',null,'Complete workflow from request to liquidation'))),
   h('div',{className:'frt-ref-toolbar',role:'group','aria-label':'Fund Tracker actions'},
    h('span',{className:'frt-ref-pill',title:'Signed FRT company'},result.companyCode),
    h('span',{className:'frt-ref-company-name'},selectedCompany?.name||''),
    actions.map(([label,name,section,title,variant,action])=>actionButton(label,name,{key:label,className:'frt-ref-action'+variant,title,
     ...(action?{'data-action':action,disabled:busy||!result.requests?.length}:section?{'data-action':'frt-ui-dialog','data-frt-section':section}:{disabled:true})})),
    actionButton('Refresh','refresh',{className:'frt-ref-action frt-ref-refresh','data-action':'frt-finance-refresh',disabled:busy,'aria-label':'Refresh Fund Released Tracker'}))),
  h('p',{className:'frt-lifecycle-note'},'Metrics for '+result.companyCode+', the requesting company · select a card to filter the list below.'),
  h('div',{className:'frt-ref-metrics'},metrics.map(([label,key,tone,symbol,status])=>button([
   h('span',{className:'frt-ref-metric-copy',key:'copy'},h('span',null,label),h('strong',null,count(summary[key]))),
   h('span',{className:'frt-ref-metric-icon','aria-hidden':true,key:'icon'},h(AppIcon,{name:symbol,size:21}))
  ],{key,className:'frt-ref-metric frt-ref-metric-button frt-ref-'+tone+(filter===status&&status!=='all'?' is-selected':''),
   'data-action':'frt-finance-filter-status','data-status':status,'aria-pressed':String(filter===status)}))),
  h('div',{className:'frt-ref-analytics'},
   h('section',{className:'frt-ref-chart'},h('header',null,h('strong',null,'Status Distribution'),h('small',null,'Verified domain status counts · select a status to open its requests')),
    h(Distribution,{summary}),h('div',{className:'frt-ref-legend'},
     [['Completed','completed','is-complete'],['In progress','in_progress','is-progress'],['Pending approval','pending','is-pending']].map(([label,status,tone])=>
      button([h('i',{key:'dot',className:'frt-ref-dot '+tone,'aria-hidden':true}),label],{key:status,'data-action':'frt-finance-filter-status','data-status':status})))),
   h('section',{className:'frt-ref-chart'},h('header',null,h('strong',null,'Request Overview'),h('small',null,'Status comparison')),h(Comparison,{summary}))),
  h(LiquidationAging,{result}));
}
