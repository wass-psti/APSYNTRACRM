// CP-FT-ANALYTICS-01: FuelTrans "Analytics & Audit", rebuilt from the original portal.
// Pure computations over the authorized ticket snapshot (archived tickets excluded),
// the trigger-written ticket event log, the station registry and the server-side
// technician analytics; plus markup for the eight tabs. No invented values:
// anything not recorded on a ticket is reported as missing, never estimated.
import {CLIENTS,STATUS,PRIORITIES} from './ticket-domain.js';
import {formatDuration} from './timer-domain.js';

export const ANALYTICS_TABS=Object.freeze([
 ['executive','Executive','zap'],['analytics','Analytics','bars'],['lifecycle','Lifecycle','clock'],['client','Client','building'],
 ['downtime','Downtime','pulse'],['technicians','Technicians','users'],['audit','Audit Trail','shield'],['export','Export','download']
]);
export const PERIODS=Object.freeze([['all','All Time'],['today','Today'],['7d','Last 7 Days'],['30d','Last 30 Days'],['6m','Last 6 Months'],['12m','Last 12 Months'],['custom','Custom Range']]);
const DAY=86400000;
const CLIENT_COLORS={UNIOIL:'#22a06b',ARAMCO:'#1f6feb',PETRON:'#e5484d',REPHIL:'#f0a020',Unknown:'#8b95a5'};
const PRIORITY_COLORS={Low:'#6d3fe0',Medium:'#1d5be6',High:'#f0a020',Critical:'#e5484d',Unspecified:'#8b95a5'};
const L2_STATUSES=new Set(['Escalated to L2','Under L2 Review']);

/* ---------- Ticket fields ---------- */
const payloadOf=row=>row?.payload&&typeof row.payload==='object'&&!Array.isArray(row.payload)?row.payload:{};
const ms=value=>{const t=Date.parse(value||'');return Number.isFinite(t)?t:null;};
export function ticketFacts(row,now=Date.now()){
 const p=payloadOf(row);
 const created=ms(p.createdAt||row.created_at);
 const status=STATUS.includes(row.status)?row.status:'Unknown';
 const resolved=status==='Resolved';
 const closed=resolved?ms(p.closureDate):null;
 const firstResponse=ms(p.l1ResponseDate);
 const priorityRaw=String(p.priorityLevel||p.priority||'').trim();
 const priority=PRIORITIES.find(x=>x.toLowerCase()===priorityRaw.toLowerCase())||'Unspecified';
 const systemType=String(p.systemType||'').trim().slice(0,60)||'Unspecified';
 const client=CLIENTS.includes(String(row.client_code||'').toUpperCase())?String(row.client_code).toUpperCase():'Unknown';
 const downtime=typeof p.downtimeMinutes==='number'&&Number.isFinite(p.downtimeMinutes)&&p.downtimeMinutes>=0&&p.downtimeMinutes<=1000000?p.downtimeMinutes:null;
 return {
  id:row.id,number:String(row.ticket_number||p.ticketId||row.id),title:String(p.name||p.title||'Untitled ticket'),
  client,status,resolved,priority,systemType,downtime,created,closed,firstResponse,
  escalated:Boolean(row.assigned_l2)||L2_STATUSES.has(status),
  stationId:String(p.stationId||'').trim(),stationName:String(p.stationName||'').trim(),
  age:created===null?null:Math.max(0,(closed??now)-created),
  response:created!==null&&firstResponse!==null&&firstResponse>=created?firstResponse-created:null,
  resolution:created!==null&&closed!==null&&closed>=created?closed-created:null
 };
}
export function liveTickets(rows,now=Date.now()){return (Array.isArray(rows)?rows:[]).filter(r=>r&&r.archived!==true&&!r.deleted_at).map(r=>ticketFacts(r,now));}

/* ---------- Periods ---------- */
function startOfDay(t){const d=new Date(t);d.setHours(0,0,0,0);return d.getTime();}
export function periodRange(key,{now=Date.now(),from='',to=''}={}){
 const end=now+1;
 if(key==='today')return {from:startOfDay(now),to:end,label:'Today'};
 if(key==='7d')return {from:now-7*DAY,to:end,label:'Last 7 Days'};
 if(key==='30d')return {from:now-30*DAY,to:end,label:'Last 30 Days'};
 if(key==='6m'){const d=new Date(now);d.setMonth(d.getMonth()-6);return {from:d.getTime(),to:end,label:'Last 6 Months'};}
 if(key==='12m'){const d=new Date(now);d.setFullYear(d.getFullYear()-1);return {from:d.getTime(),to:end,label:'Last 12 Months'};}
 if(key==='custom'){
  const a=/^\d{4}-\d{2}-\d{2}$/.test(from)?new Date(from+'T00:00:00').getTime():null;
  const b=/^\d{4}-\d{2}-\d{2}$/.test(to)?new Date(to+'T00:00:00').getTime()+DAY:null;
  if(a!==null&&b!==null&&b<=a)throw Error('The custom range must end on or after its start date.');
  return {from:a,to:b,label:`${from||'earliest'} to ${to||'latest'}`};
 }
 return {from:null,to:null,label:'All Time'};
}
export function inPeriod(rows,range){
 return rows.filter(row=>{
  const t=ms(payloadOf(row).createdAt||row.created_at);
  if(range.from===null&&range.to===null)return true;
  return t!==null&&(range.from===null||t>=range.from)&&(range.to===null||t<range.to);
 });
}

/* ---------- Metrics ---------- */
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const countBy=(items,key,order=[])=>{
 const map=new Map(order.map(k=>[k,0]));
 for(const item of items){const k=key(item);map.set(k,(map.get(k)||0)+1);}
 return [...map].map(([name,value])=>({name,value}));
};
export function executiveMetrics(tickets,now=Date.now()){
 const today=startOfDay(now),yesterday=today-DAY;
 const createdBetween=(a,b)=>tickets.filter(t=>t.created!==null&&t.created>=a&&t.created<b).length;
 const active=tickets.filter(t=>!t.resolved);
 const critical=active.filter(t=>t.priority==='Critical').length,high=active.filter(t=>t.priority==='High').length;
 return {
  today:createdBetween(today,now+1),yesterday:createdBetween(yesterday,today),
  week:createdBetween(now-7*DAY,now+1),month:createdBetween(now-30*DAY,now+1),
  critical,high,criticalHigh:critical+high,
  closed:tickets.length-active.length,active:active.length,
  systems:countBy(tickets,t=>t.systemType).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name)),
  clients:countBy(tickets,t=>t.client,CLIENTS.slice()).filter(c=>c.value>0||c.name!=='Unknown')
 };
}
export function analyticsMetrics(tickets){
 const resolved=tickets.filter(t=>t.resolved),active=tickets.length-resolved.length;
 const downtimes=tickets.map(t=>t.downtime).filter(v=>v!==null);
 return {
  total:tickets.length,open:active,criticalActive:tickets.filter(t=>!t.resolved&&t.priority==='Critical').length,
  avgResolution:mean(resolved.map(t=>t.resolution).filter(v=>v!==null)),
  closureRate:tickets.length?resolved.length/tickets.length:null,
  totalDowntime:downtimes.reduce((a,b)=>a+b,0),avgDowntime:mean(downtimes),downtimeTickets:downtimes.length,
  statuses:countBy(tickets,t=>t.status,STATUS.slice()).filter(s=>s.name!=='Unknown'||s.value),
  priorities:countBy(tickets,t=>t.priority,PRIORITIES.slice()).filter(p=>p.name!=='Unspecified'||p.value),
  clients:countBy(tickets,t=>t.client,CLIENTS.slice()).filter(c=>c.value>0)
 };
}
export function clientMetrics(tickets,client,stations=[]){
 const scoped=client==='all'?tickets:tickets.filter(t=>t.client===client);
 const resolved=scoped.filter(t=>t.resolved);
 const resolutionTimes=resolved.map(t=>t.resolution).filter(v=>v!==null);
 // Incidents count only for stations registered in Station Manager (matched by network + Site ID).
 const registry=new Map(stations.map(s=>[`${s.network}|${String(s.siteId).toUpperCase()}`,s]));
 const perStation=new Map();
 for(const t of scoped){
  const station=t.stationId&&registry.get(`${t.client}|${t.stationId.toUpperCase()}`);
  if(!station)continue;
  const row=perStation.get(station.id)||{id:station.id,name:`${station.network} ${station.name}`.trim(),siteId:station.siteId,value:0};
  row.value++;perStation.set(station.id,row);
 }
 return {
  total:scoped.length,closed:resolved.length,avgResolution:mean(resolutionTimes),resolutionSample:resolutionTimes.length,
  escalationRate:scoped.length?scoped.filter(t=>t.escalated).length/scoped.length:null,
  issueTypes:countBy(scoped,t=>t.systemType).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name)),
  topStations:[...perStation.values()].sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name)).slice(0,5),
  stationsRegistered:stations.length
 };
}
export function downtimeMetrics(tickets,rates={}){
 const withDowntime=tickets.filter(t=>t.downtime!==null&&t.downtime>0);
 const bySystem=new Map(),byClient=new Map();let loss=0,unpriced=0;
 for(const t of withDowntime){
  bySystem.set(t.systemType,(bySystem.get(t.systemType)||0)+t.downtime);
  byClient.set(t.client,(byClient.get(t.client)||0)+t.downtime);
  const rate=Number(rates?.[t.systemType]);
  if(Number.isFinite(rate)&&rate>=0)loss+=t.downtime/60*rate;else unpriced++;
 }
 const total=withDowntime.reduce((a,t)=>a+t.downtime,0);
 return {
  totalMinutes:total,incidents:withDowntime.length,avgMinutes:withDowntime.length?total/withDowntime.length:null,
  estimatedLoss:Math.round(loss*100)/100,unpriced,ratesSet:Object.keys(rates||{}).length>0,
  bySystem:[...bySystem].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value),
  byClient:[...byClient].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value)
 };
}
export function responseMetrics(tickets){
 const times=tickets.map(t=>t.response).filter(v=>v!==null);
 return {avgResponse:mean(times),responded:times.length};
}
export function parseTechnicianAnalytics(result,workspaceId){
 if(!result||result.contract!=='fueltrans-technician-analytics-v1'||result.workspaceId!==workspaceId||!Array.isArray(result.groups)||!Array.isArray(result.people))throw Error('Technician analytics returned an unexpected response.');
 const n=v=>Number.isFinite(Number(v))?Number(v):0;
 const group=g=>({group:String(g.group||'Former member'),people:n(g.people),claims:n(g.claims),claimsL1:n(g.claimsL1),claimsL2:n(g.claimsL2),resolutions:n(g.resolutions),escalations:n(g.escalations),active:n(g.active)});
 return {activeL1:n(result.activeL1),activeL2:n(result.activeL2),unassignedActive:n(result.unassignedActive),
  groups:result.groups.map(group),people:result.people.map(p=>({...group(p),userId:String(p.userId||''),name:String(p.name||'Former member')}))};
}

/* ---------- Audit feed ---------- */
export const AUDIT_FILTERS=Object.freeze([['all','All Events'],['created','Created'],['status','Status changes'],['assignment','Assignments'],['archive','Archive & delete']]);
const STATE_LABEL=v=>v===null||v===undefined||v===''?'Unassigned':String(v);
export function auditFeed(events,{tickets=new Map(),people=new Map(),filter='all'}={}){
 const name=id=>id?people.get(id)||'a team member':'Unassigned';
 const items=[];
 for(const e of Array.isArray(events)?events:[]){
  const b=e.before_state&&typeof e.before_state==='object'?e.before_state:{},a=e.after_state&&typeof e.after_state==='object'?e.after_state:{};
  const ticket=tickets.get(e.ticket_id);
  const base={id:e.id,at:e.recorded_at,ticket:ticket?.title||e.ticket_id,ticketNumber:ticket?.number||e.ticket_id,actor:e.actor_user_id?name(e.actor_user_id):'System'};
  const type=String(e.event_type||'');
  if(type==='ticket.created')items.push({...base,kind:'created',title:'Ticket Created',detail:ticket?.title||'New ticket'});
  else if(type==='ticket.status_changed')items.push({...base,kind:'status',title:a.status==='Resolved'?'Ticket Resolved':'Ticket Status changed',detail:`${STATE_LABEL(b.status)} → ${STATE_LABEL(a.status)}`});
  else if(type==='ticket.assignment_changed'){
   for(const [field,label] of [['assigned_l1','Assigned L1 changed'],['assigned_l2','Assigned L2 changed']])
    if((b[field]??null)!==(a[field]??null))items.push({...base,kind:'assignment',title:label,detail:`${b[field]?name(b[field]):'Unassigned'} → ${a[field]?name(a[field]):'Unassigned'}`});
  }
  else if(type==='ticket.archive_changed')items.push({...base,kind:'archive',title:a.archived?'Ticket archived':'Ticket unarchived',detail:''});
  else if(type==='ticket.deleted'||type==='ticket.soft_deleted')items.push({...base,kind:'archive',title:'Ticket deleted',detail:''});
  else if(type==='ticket.restored')items.push({...base,kind:'archive',title:'Ticket restored',detail:''});
  else items.push({...base,kind:'updated',title:'Ticket details updated',detail:''});
 }
 return filter==='all'?items:items.filter(item=>item.kind===filter||(filter==='status'&&item.kind==='status'));
}

/* ---------- Formatting ---------- */
export const fmtDuration=value=>value===null||value===undefined?'—':formatDuration(value);
export function fmtMinutes(minutes){
 if(minutes===null||minutes===undefined)return '0m';
 const m=Math.round(minutes);if(m<60)return m+'m';
 const h=Math.floor(m/60),r=m%60;if(h<24)return r?`${h}h ${r}m`:`${h}h`;
 const d=Math.floor(h/24);return `${d}d ${h%24}h`;
}
export const fmtHours=minutes=>`${Math.round((minutes||0)/60*10)/10}h`.replace('.0h','h');
export const fmtPercent=v=>v===null?'—':`${Math.round(v*1000)/10}%`;
export const fmtPeso=v=>'₱'+(Number(v)||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});

/* ---------- Charts (SVG, no inline styles) ---------- */
function niceMax(value){if(value<=0)return 4;const p=10**Math.floor(Math.log10(value));const n=value/p;return (n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p;}
export function barChart(items,{h,colors,height=260,width=640,empty='No data recorded'}={}){
 if(!items.length||items.every(i=>!i.value))return `<p class="aa-empty">${h(empty)}</p>`;
 const W=width,H=height,left=44,bottom=30,top=10,right=10,max=niceMax(Math.max(...items.map(i=>i.value))),plotW=W-left-right,plotH=H-top-bottom;
 const slot=plotW/items.length,bar=Math.min(170,slot*0.8);
 const ticks=[0,0.25,0.5,0.75,1].map(f=>{const y=top+plotH*(1-f),v=Math.round(max*f*100)/100;return `<line class="aa-grid" x1="${left}" x2="${W-right}" y1="${y}" y2="${y}"/><text class="aa-tick" x="${left-6}" y="${y+4}" text-anchor="end">${v}</text>`;}).join('');
 const bars=items.map((item,i)=>{const bh=plotH*item.value/max,x=left+slot*i+(slot-bar)/2,y=top+plotH-bh,color=typeof colors==='function'?colors(item,i):colors||'#1d5be6';
  return `<g><title>${h(item.name)}: ${h(item.value)}</title><rect x="${x}" y="${y}" width="${bar}" height="${Math.max(bh,item.value?1.5:0)}" rx="4" fill="${h(color)}"/><text class="aa-label" x="${left+slot*i+slot/2}" y="${H-10}" text-anchor="middle">${h(item.name)}</text></g>`;}).join('');
 return `<svg class="aa-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${h(items.map(i=>`${i.name} ${i.value}`).join(', '))}">${ticks}<line class="aa-axis" x1="${left}" x2="${left}" y1="${top}" y2="${top+plotH}"/><line class="aa-axis" x1="${left}" x2="${W-right}" y1="${top+plotH}" y2="${top+plotH}"/>${bars}</svg>`;
}
export function hbarChart(items,{h,color='#1d5be6',empty='No data recorded'}={}){
 if(!items.length||items.every(i=>!i.value))return `<p class="aa-empty">${h(empty)}</p>`;
 const W=640,row=40,top=8,left=130,right=20,H=top+items.length*row+30,max=niceMax(Math.max(...items.map(i=>i.value))),plotW=W-left-right;
 const grid=[0,0.25,0.5,0.75,1].map(f=>{const x=left+plotW*f;return `<line class="aa-grid" x1="${x}" x2="${x}" y1="${top}" y2="${top+items.length*row}"/><text class="aa-tick" x="${x}" y="${top+items.length*row+18}" text-anchor="middle">${Math.round(max*f*100)/100}</text>`;}).join('');
 const bars=items.map((item,i)=>{const y=top+i*row,bw=plotW*item.value/max;
  return `<g><title>${h(item.name)}: ${h(item.value)}</title><text class="aa-label" x="${left-8}" y="${y+row/2+4}" text-anchor="end">${h(item.name)}</text><rect x="${left}" y="${y+7}" width="${Math.max(bw,item.value?1.5:0)}" height="${row-14}" rx="3" fill="${h(color)}"/></g>`;}).join('');
 return `<svg class="aa-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${h(items.map(i=>`${i.name} ${i.value}`).join(', '))}">${grid}<line class="aa-axis" x1="${left}" x2="${left}" y1="${top}" y2="${top+items.length*row}"/>${bars}</svg>`;
}
export function pieChart(slices,{h,empty='No tickets recorded'}={}){
 const total=slices.reduce((a,s)=>a+s.value,0);
 if(!total)return `<p class="aa-empty">${h(empty)}</p>`;
 const cx=320,cy=130,r=100;let angle=-Math.PI/2;
 const parts=slices.filter(s=>s.value).map(s=>{
  const sweep=s.value/total*Math.PI*2,end=angle+sweep,mid=angle+sweep/2;
  const path=sweep>=Math.PI*2-1e-6?`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${h(s.color)}"/>`:
   `<path d="M${cx},${cy} L${cx+r*Math.cos(angle)},${cy+r*Math.sin(angle)} A${r},${r} 0 ${sweep>Math.PI?1:0} 1 ${cx+r*Math.cos(end)},${cy+r*Math.sin(end)} Z" fill="${h(s.color)}"/>`;
  const lx=cx+(r+22)*Math.cos(mid),ly=cy+(r+22)*Math.sin(mid);
  const label=`<text class="aa-pie-label" x="${lx}" y="${ly+5}" text-anchor="${Math.cos(mid)>=0?'start':'end'}" fill="${h(s.color)}">${h(s.name)}: ${h(s.value)}</text>`;
  angle=end;return `<g><title>${h(s.name)}: ${h(s.value)}</title>${path}${label}</g>`;
 }).join('');
 return `<svg class="aa-chart aa-pie" viewBox="0 0 640 270" role="img" aria-label="${h(slices.map(s=>`${s.name} ${s.value}`).join(', '))}">${parts}</svg>`;
}

/* ---------- Icons ---------- */
const PATHS={
 zap:'<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',bars:'<path d="M3 3v18h18M8 17V9m5 8V5m5 12v-5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 building:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-4h6v4M8 7h2m4 0h2M8 11h2m4 0h2"/>',pulse:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
 users:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8m6 9c0-3-2-5-4-6"/>',shield:'<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 21h16"/>',alert:'<path d="M12 3 2 21h20zM12 10v5m0 3v.5"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4M9 2h6"/>',peso:'<path d="M7 21V4h6a4 4 0 0 1 0 8H7M4 8h12M4 11h12"/>',trend:'<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
 award:'<circle cx="12" cy="9" r="6"/><path d="m8 14-2 7 6-3 6 3-2-7"/>',lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',file:'<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
 filter:'<path d="M3 4h18l-7 9v6l-4 2v-8z"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',plus:'<path d="M12 5v14M5 12h14"/>'
};
export const aaIcon=name=>`<svg class="aa-ic" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]||''}</svg>`;

/* ---------- Markup ---------- */
const card=(label,value,{h,icon,sub='',tone=''})=>`<div class="aa-card${tone?' aa-'+tone:''}"><div class="aa-card-top"><span>${h(label)}</span>${icon?aaIcon(icon):''}</div><strong>${h(value)}</strong>${sub?`<small>${h(sub)}</small>`:''}</div>`;
const panel=(title,body,extra='')=>`<section class="aa-panel${extra}"><h3>${title}</h3>${body}</section>`;
export const clientColor=name=>CLIENT_COLORS[name]||'#8b95a5';

export function renderTabs(active,{h}){
 return `<nav class="aa-tabs" role="tablist" aria-label="Analytics sections">${ANALYTICS_TABS.map(([key,label,icon])=>`<button type="button" role="tab" class="aa-tab${key===active?' is-active':''}" aria-selected="${key===active}" data-aa-tab="${key}">${aaIcon(icon)}${h(label)}</button>`).join('')}</nav>`;
}
export function renderExecutive(m,{h}){
 const delta=m.today-m.yesterday;
 return `<div class="aa-cards aa-4">
  ${card('Today',String(m.today),{h,icon:'pulse',sub:`vs yesterday${m.yesterday||delta?` (${delta>=0?'+':''}${delta})`:''}`})}
  ${card('This Week',String(m.week),{h,icon:'clock',sub:'Last 7 days'})}
  ${card('This Month',String(m.month),{h,icon:'users',sub:'Last 30 days'})}
  ${card('Critical/High',String(m.criticalHigh),{h,icon:'alert',sub:`${m.critical} Critical, ${m.high} High · still active`,tone:'danger'})}
 </div>
 <div class="aa-grid-2">
  ${panel('Ticket Status',pieChart([{name:'Closed',value:m.closed,color:'#22a06b'},{name:'Active',value:m.active,color:'#4f8ef7'}],{h}))}
  ${panel('System Type Breakdown',barChart(m.systems,{h,colors:'#1d7fd6'}))}
 </div>
 ${panel('Tickets by Client',barChart(m.clients,{h,width:1280,height:300,colors:item=>clientColor(item.name)}))}`;
}
export function renderAnalytics(m,{h}){
 return `<div class="aa-cards aa-4">
  ${card('Total Tickets',String(m.total),{h,icon:'check'})}
  ${card('Open Tickets',String(m.open),{h,icon:'clock'})}
  ${card('Critical Active',String(m.criticalActive),{h,icon:'alert',tone:m.criticalActive?'alert':''})}
  ${card('Avg Resolution',fmtDuration(m.avgResolution),{h,icon:'timer',sub:'mean time to resolve'})}
 </div>
 <div class="aa-cards aa-3 aa-compact">
  ${card('Closure Rate',fmtPercent(m.closureRate),{h})}
  ${card('Total Downtime',fmtMinutes(m.totalDowntime),{h})}
  ${card('Avg Downtime',fmtMinutes(m.avgDowntime),{h,sub:m.downtimeTickets?`${m.downtimeTickets} tickets with recorded downtime`:'No downtime recorded'})}
 </div>
 <div class="aa-grid-2">
  ${panel('Status Distribution',hbarChart(m.statuses,{h}))}
  ${panel('Priority Breakdown',barChart(m.priorities,{h,colors:item=>PRIORITY_COLORS[item.name]||'#8b95a5'}))}
 </div>
 ${panel('Client Organization Breakdown',barChart(m.clients,{h,width:1280,height:300,colors:item=>clientColor(item.name)}))}`;
}
function ageTone(t){if(t.resolved||t.age===null)return '';return t.age>7*DAY?'aa-red':t.age>3*DAY?'aa-amber':'';}
function responseTone(t){if(t.response===null)return 'aa-muted';return t.response>3*DAY?'aa-red':t.response>DAY?'aa-amber':'';}
export function renderLifecycle(tickets,{h,limit=50}){
 const rows=tickets.slice().sort((a,b)=>(b.created??0)-(a.created??0));
 const shown=rows.slice(0,limit);
 return `<header class="aa-section-head"><h2>Ticket Lifecycle</h2><p>Age, Response Time, and Resolution Time computed from live ticket data</p></header>
 <div class="aa-table-wrap"><table class="aa-table"><thead><tr><th>Ticket</th><th>Client</th><th>Status</th><th class="aa-num">Age</th><th class="aa-num">Response Time</th><th class="aa-num">Resolution Time</th><th class="aa-num">Downtime</th></tr></thead>
 <tbody>${shown.map(t=>`<tr><td><code>${h(t.number)}</code><span class="aa-ticket-title">${h(t.title)}</span></td>
  <td><span class="aa-client"><i class="aa-dot aa-dot-${h(t.client.toLowerCase())}"></i>${h(t.client)}</span></td>
  <td><span class="aa-status${t.resolved?' is-closed':''}">${h(t.resolved?'Closed':t.status==='Open'?'Open':t.status)}</span></td>
  <td class="aa-num ${ageTone(t)}">${h(fmtDuration(t.age))}</td>
  <td class="aa-num ${responseTone(t)}">${h(t.response===null?'Pending':fmtDuration(t.response))}</td>
  <td class="aa-num aa-green">${h(t.resolution!==null?fmtDuration(t.resolution):fmtDuration(t.age))}</td>
  <td class="aa-num">${h(t.downtime?fmtMinutes(t.downtime):'—')}</td></tr>`).join('')||'<tr><td colspan="7" class="aa-empty">No tickets recorded.</td></tr>'}</tbody></table></div>
 ${rows.length>shown.length?`<div class="aa-more"><span>Showing ${shown.length} of ${rows.length} tickets</span><button type="button" class="aa-btn" data-aa-more>Show 50 more</button></div>`:`<p class="aa-foot">${rows.length} tickets</p>`}`;
}
export function renderClient(m,{h,client,stationsNote=''}){
 const max=Math.max(1,...m.topStations.map(s=>s.value));
 const stations=m.topStations.length?`<ol class="aa-stations">${m.topStations.map(s=>`<li><span>${h(s.name)}</span><meter min="0" max="${max}" value="${s.value}" aria-label="${h(s.name)} incidents">${s.value}</meter><strong>${s.value}</strong></li>`).join('')}</ol>`
  :`<div class="aa-empty aa-empty-tall">${aaIcon('building')}<p>${h(stationsNote||(m.stationsRegistered?'No incidents recorded for registered stations yet.':'No stations registered yet. Stations added in Station Manager appear here once tickets reference their Site ID.'))}</p></div>`;
 return `<form class="aa-filter" data-aa-form="client"><label for="aa-client">Client:</label><select id="aa-client" name="client">${['all',...CLIENTS].map(c=>`<option value="${c}" ${c===client?'selected':''}>${c==='all'?'All Clients':c}</option>`).join('')}</select></form>
 <div class="aa-cards aa-3">
  ${card('Total Tickets',String(m.total),{h,icon:'building',sub:`${m.closed} closed`})}
  ${card('Avg Resolution',fmtDuration(m.avgResolution),{h,icon:'clock',sub:`based on ${m.resolutionSample} tickets`})}
  ${card('Escalation Rate',fmtPercent(m.escalationRate),{h,icon:'alert',sub:`of ${m.total} tickets`,tone:'warn'})}
 </div>
 <div class="aa-grid-2">
  ${panel('Issue Type Distribution',barChart(m.issueTypes,{h,colors:(item,i)=>['#1d5be6','#22a06b','#f0a020','#6d3fe0','#e5484d'][i%5]}))}
  ${panel('Top 5 Stations by Incidents',stations)}
 </div>`;
}
export function renderDowntime(m,{h,rates,canEditRates,editing=false,systemTypes=[]}){
 const lossSub=m.ratesSet?(m.unpriced?`Based on system type cost rates · ${m.unpriced} incident(s) without a rate`:'Based on system type cost rates'):'No cost rates set for system types';
 const types=[...new Set([...systemTypes,...Object.keys(rates||{})])].filter(Boolean);
 const rateForm=editing?`<form class="aa-panel aa-rates" data-aa-form="rates"><h3>Downtime cost rates</h3><p class="aa-note">Estimated loss = recorded downtime hours × the rate for the ticket's system type.</p>
  <div class="aa-rate-grid">${types.map((t,i)=>`<label><span>${h(t)} (₱ per hour)</span><input id="aa-rate-${i}" name="rate-${i}" data-system="${h(t)}" type="number" min="0" max="10000000" step="0.01" inputmode="decimal" value="${h(rates?.[t]??'')}"></label>`).join('')||'<p class="aa-note">No system types recorded on tickets yet.</p>'}</div>
  <div class="aa-actions"><button type="button" class="aa-btn" data-aa-rates-cancel>Cancel</button><button type="submit" class="aa-btn aa-btn-primary">Save rates</button></div></form>`:'';
 return `<div class="aa-cards aa-3">
  ${card('Total Downtime',fmtHours(m.totalMinutes),{h,icon:'clock',sub:'Cumulative service interruption',tone:'amber-icon'})}
  ${card('Estimated Loss',fmtPeso(m.estimatedLoss),{h,icon:'peso',sub:lossSub,tone:'loss'})}
  ${card('Avg Per Incident',fmtMinutes(m.avgMinutes),{h,icon:'trend',sub:'Average downtime duration'})}
 </div>
 ${canEditRates&&!editing?`<div class="aa-inline-actions"><button type="button" class="aa-btn" data-aa-rates-edit>${aaIcon('peso')}Set cost rates</button></div>`:''}
 ${rateForm}
 <div class="aa-grid-2">
  ${panel('Impact by System Type',m.bySystem.length?barChart(m.bySystem.map(x=>({name:x.name,value:Math.round(x.value)})),{h,colors:'#f0a020'}):`<div class="aa-empty aa-empty-tall"><p>No downtime data recorded</p></div>`)}
  ${panel('Downtime by Client',m.byClient.length>1?barChart(m.byClient.map(x=>({name:x.name,value:Math.round(x.value)})),{h,colors:item=>clientColor(item.name)}):`<div class="aa-empty aa-empty-tall">${aaIcon('peso')}<p>No cross-client data available</p></div>`)}
 </div>`;
}
const plural=(n,word)=>n===1?word:word+'s';
export function renderTechnicians(data,{h,response,error=''}){
 if(error)return `<div class="aa-callout aa-callout-muted">${aaIcon('lock')}<div><strong>Technician analytics unavailable</strong><p>${h(error)}</p></div></div>`;
 if(!data)return '<p class="aa-empty">Loading technician analytics…</p>';
 const totalResolved=data.groups.reduce((a,g)=>a+g.resolutions,0),totalClaims=data.groups.reduce((a,g)=>a+g.claims,0);
 const top=data.groups.slice().sort((a,b)=>b.resolutions-a.resolutions)[0];
 const claimer=data.groups.slice().sort((a,b)=>b.claims-a.claims)[0];
 const share=(v,t)=>t?Math.round(v/t*100):0;
 return `<div class="aa-cards aa-3">
  ${card('L1 Workload',String(data.activeL1),{h,icon:'users',sub:'Active L1 assignments'})}
  ${card('L2 Workload',String(data.activeL2),{h,icon:'users',sub:'Escalated tickets with L2'})}
  ${card('Avg Response Time',fmtDuration(response.avgResponse),{h,icon:'clock',sub:`L1 response · ${response.responded} tickets`})}
 </div>
 <div class="aa-callout">${aaIcon('award')}<div><strong>Productivity Overview</strong><p>${totalClaims||totalResolved?`<b>${h(claimer?.claims?claimer.group+'s':'—')}</b> claim the most tickets (${share(claimer?.claims||0,totalClaims)}% of claims) and <b>${h(top?.resolutions?top.group+'s':'—')}</b> resolve the most (${share(top?.resolutions||0,totalResolved)}% of resolutions). `:'No claims or resolutions recorded yet. '}L1 engineers are working <b>${data.activeL1}</b> active ${plural(data.activeL1,'ticket')}, L2 engineers <b>${data.activeL2}</b>, and <b>${data.unassignedActive}</b> active ${plural(data.unassignedActive,'ticket')} ${data.unassignedActive===1?'is':'are'} unclaimed.</p></div></div>
 ${panel('Who claims and resolves tickets',`<div class="aa-table-wrap"><table class="aa-table"><thead><tr><th>Engineer type</th><th class="aa-num">People</th><th class="aa-num">Claims (L1 / L2)</th><th class="aa-num">Resolutions</th><th class="aa-num">Escalations</th><th class="aa-num">Active now</th><th>Share of resolutions</th></tr></thead><tbody>${data.groups.map(g=>`<tr><td><span class="aa-role">${h(g.group)}</span></td><td class="aa-num">${g.people}</td><td class="aa-num">${g.claims} <small>(${g.claimsL1} / ${g.claimsL2})</small></td><td class="aa-num">${g.resolutions}</td><td class="aa-num">${g.escalations}</td><td class="aa-num">${g.active}</td><td><span class="aa-share"><meter min="0" max="100" value="${share(g.resolutions,totalResolved)}" aria-label="${h(g.group)} share of resolutions"></meter>${share(g.resolutions,totalResolved)}%</span></td></tr>`).join('')||'<tr><td colspan="7" class="aa-empty">No ticket activity recorded.</td></tr>'}</tbody></table></div>`)}
 ${panel('Engineers',`<div class="aa-table-wrap"><table class="aa-table"><thead><tr><th>Name</th><th>Engineer type</th><th class="aa-num">Claims</th><th class="aa-num">Resolutions</th><th class="aa-num">Escalations</th><th class="aa-num">Active now</th></tr></thead><tbody>${data.people.slice(0,20).map(p=>`<tr><td>${h(p.name)}</td><td><span class="aa-role">${h(p.group)}</span></td><td class="aa-num">${p.claims}</td><td class="aa-num">${p.resolutions}</td><td class="aa-num">${p.escalations}</td><td class="aa-num">${p.active}</td></tr>`).join('')||'<tr><td colspan="6" class="aa-empty">No engineers with recorded activity.</td></tr>'}</tbody></table></div>`)}`;
}
const AUDIT_ICON={created:'calendar',status:'arrow',assignment:'users',archive:'file',updated:'clock'};
export function renderAudit(items,{h,filter,total,friendlyTime=v=>v}){
 return `<header class="aa-section-head"><h2>Audit Event Feed</h2><p>All ticket lifecycle events — creation, status transitions, assignments, archive and deletion</p></header>
 <form class="aa-filter aa-filter-row" data-aa-form="audit">${aaIcon('filter')}<label class="aa-sr" for="aa-audit-filter">Event type</label><select id="aa-audit-filter" name="filter">${AUDIT_FILTERS.map(([k,l])=>`<option value="${k}" ${k===filter?'selected':''}>${l}</option>`).join('')}</select><span class="aa-count">${items.length} events${total>items.length?` of ${total}`:''}</span></form>
 <ol class="aa-feed">${items.map(e=>`<li><span class="aa-feed-icon aa-k-${h(e.kind)}">${aaIcon(AUDIT_ICON[e.kind]||'clock')}</span><div><p><strong>${h(e.title)}</strong> <span class="aa-muted">on "${h(e.ticket.length>36?e.ticket.slice(0,36)+'…':e.ticket)}"</span></p>${e.detail?`<p class="aa-detail">${h(e.detail)}</p>`:''}<p class="aa-actor">by ${h(e.actor)} · <code>${h(e.ticketNumber)}</code></p></div><time datetime="${h(e.at)}">${h(friendlyTime(e.at))}</time></li>`).join('')||'<li class="aa-empty">No events recorded.</li>'}</ol>`;
}
export function renderExport(state,{h,canExport}){
 const clientOptions=selected=>`<option value="">Select a client...</option>${CLIENTS.map(c=>`<option value="${c}" ${c===selected?'selected':''}>${c}</option>`).join('')}`;
 const range=(()=>{try{return periodRange(state.period,{from:state.from,to:state.to});}catch{return {label:'Custom Range'};}})();
 return `<header class="aa-section-head"><h2>Export Reports</h2><p>Generate Excel and PDF reports with lifecycle metrics</p></header>
 <div class="aa-callout">${aaIcon('lock')}<div><strong>${canExport?'Full Export Access':'Export not available'}</strong><p>Lifecycle and Client Summary reports are exported one client at a time to keep each company's data confidential.</p></div></div>
 <form class="aa-period" data-aa-form="period"><p class="aa-period-title">${aaIcon('calendar')}Time Period</p><div class="aa-chips" role="group" aria-label="Time period">${PERIODS.map(([k,l])=>`<button type="button" class="aa-chip${state.period===k?' is-active':''}" aria-pressed="${state.period===k}" data-aa-period="${k}">${l}</button>`).join('')}</div>
 ${state.period==='custom'?`<div class="aa-custom"><label>From <input id="aa-from" name="from" type="date" value="${h(state.from)}"></label><label>To <input id="aa-to" name="to" type="date" value="${h(state.to)}"></label></div>`:''}</form>
 <div class="aa-grid-2">
  <section class="aa-panel aa-export"><div class="aa-export-head"><h3>${aaIcon('file')}Full Ticket Lifecycle</h3><span>EXCEL</span></div>
   <p>One sheet, one row per ticket: dates, site &amp; station, category, status, Age, Response &amp; Resolution times, downtime, problem description and resolution details.</p>
   <label for="aa-lifecycle-client">Client company</label><select id="aa-lifecycle-client" name="lifecycleClient" data-aa-export-client="lifecycle">${clientOptions(state.lifecycleClient)}</select>
   <button type="button" class="aa-btn aa-btn-primary aa-btn-block" data-aa-export="lifecycle" ${canExport&&state.lifecycleClient?'':'disabled'}>${aaIcon('download')}Export Client Lifecycle (.xlsx)</button></section>
  <section class="aa-panel aa-export"><div class="aa-export-head"><h3>${aaIcon('bars')}Client Summary</h3><span>PDF</span></div>
   <p>Performance summary for a single client company — closure rate, critical tickets, downtime, and tickets by category.</p>
   <label for="aa-summary-client">Client company</label><select id="aa-summary-client" name="summaryClient" data-aa-export-client="summary">${clientOptions(state.summaryClient)}</select>
   <button type="button" class="aa-btn aa-btn-block" data-aa-export="summary" ${canExport&&state.summaryClient?'':'disabled'}>${aaIcon('download')}Export Client Summary</button>
   <p class="aa-note">${aaIcon('lock')}Each file contains one company's data only.</p></section>
 </div>
 <p class="aa-scope">${aaIcon('shield')}Lifecycle scope: ${h(state.lifecycleClient||'no client selected')} · ${h(range.label)}</p>`;
}
export function renderAnalyticsPage(tab,body,{h}){
 return `<div class="aa-page"><header class="aa-head"><h1>Analytics &amp; Audit</h1><p>Comprehensive ticket audit and lifecycle analytics</p></header>${renderTabs(tab,{h})}<div class="aa-body" role="tabpanel">${body}</div></div>`;
}
