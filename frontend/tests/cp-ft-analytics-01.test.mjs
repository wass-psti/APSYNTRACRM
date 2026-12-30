// CP-FT-ANALYTICS-01: FuelTrans Analytics & Audit computations, markup and wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ticketFacts,liveTickets,periodRange,inPeriod,executiveMetrics,analyticsMetrics,clientMetrics,downtimeMetrics,responseMetrics,
 parseTechnicianAnalytics,auditFeed,fmtMinutes,fmtHours,fmtPercent,fmtPeso,barChart,pieChart,renderClient,renderExport,renderTabs,renderTechnicians,ANALYTICS_TABS} from '../fueltrans/analytics-audit01.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ws='11111111-1111-4111-8111-111111111111';
const NOW=Date.parse('2026-12-05T12:00:00Z'),H=3600000,D=24*H;
const iso=t=>new Date(t).toISOString();
const row=(id,o={})=>({workspace_id:ws,id,ticket_number:'UNI-'+id,client_code:'UNIOIL',status:'Open',archived:false,payload:{name:'T'+id,createdAt:iso(NOW-D),...(o.payload||{})},...o,payload:{name:'T'+id,createdAt:iso(NOW-D),...(o.payload||{})}});
const rows=[
 row('1',{status:'Resolved',payload:{createdAt:iso(NOW-3*D),l1ResponseDate:iso(NOW-3*D+2*H),closureDate:iso(NOW-2*D),systemType:'POS',priorityLevel:'Medium',downtimeMinutes:90,stationId:'1010b'}}),
 row('2',{status:'Open',payload:{createdAt:iso(NOW-2*H),systemType:'POS',priorityLevel:'Critical'}}),
 row('3',{client_code:'ARAMCO',status:'Under L2 Review',assigned_l2:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',payload:{createdAt:iso(NOW-40*D),systemType:'Wet Stock',priority:'high',downtimeMinutes:30}}),
 row('4',{status:'Resolved',payload:{createdAt:iso(NOW-10*D),closureDate:iso(NOW-9*D),systemType:'Both'}}),
 row('5',{status:'Resolved',archived:true,payload:{createdAt:iso(NOW-D)}})
];
const tickets=liveTickets(rows,NOW);

test('ticket facts: lifecycle times come only from recorded timestamps',()=>{
 const t=ticketFacts(rows[0],NOW);
 assert.equal(t.response,2*H);assert.equal(t.resolution,D);assert.equal(t.age,D);assert.equal(t.priority,'Medium');
 const open=ticketFacts(rows[1],NOW);
 assert.equal(open.response,null,'no invented response');assert.equal(open.resolution,null);assert.equal(open.age,2*H);
 assert.equal(ticketFacts(rows[2],NOW).priority,'High','case-insensitive priority');
 assert.ok(ticketFacts(rows[2],NOW).escalated);
 assert.equal(tickets.length,4,'archived tickets excluded');
});

test('executive and analytics metrics',()=>{
 const e=executiveMetrics(tickets,NOW);
 assert.equal(e.today,1);assert.equal(e.week,2);assert.equal(e.month,3);
 assert.deepEqual([e.critical,e.high,e.criticalHigh],[1,1,2]);
 assert.deepEqual([e.closed,e.active],[2,2]);
 assert.deepEqual(e.clients.map(c=>[c.name,c.value]),[['UNIOIL',3],['ARAMCO',1],['REPHIL',0],['PETRON',0]]);
 const a=analyticsMetrics(tickets);
 assert.equal(a.total,4);assert.equal(a.open,2);assert.equal(a.criticalActive,1);
 assert.equal(a.closureRate,0.5);assert.equal(a.avgResolution,D);assert.equal(a.totalDowntime,120);assert.equal(a.avgDowntime,60);
 assert.equal(a.statuses.find(s=>s.name==='Under L2 Review').value,1);
});

test('client metrics: escalation rate and Top 5 Stations from registered stations only',()=>{
 const none=clientMetrics(tickets,'all',[]);
 assert.equal(none.topStations.length,0,'empty until stations are registered');
 assert.equal(none.escalationRate,0.25);
 const stations=[{id:'s1',network:'UNIOIL',siteId:'1010B',name:'FB HARRISON'},{id:'s2',network:'ARAMCO',siteId:'1010B',name:'Other network'}];
 const withStations=clientMetrics(tickets,'all',stations);
 assert.deepEqual(withStations.topStations,[{id:'s1',name:'UNIOIL FB HARRISON',siteId:'1010B',value:1}],'matched by network + Site ID');
 assert.equal(clientMetrics(tickets,'ARAMCO',stations).total,1);
 assert.match(renderClient(none,{h,client:'all'}),/Top 5 Stations by Incidents[\s\S]*No stations registered yet/);
 assert.match(renderClient(withStations,{h,client:'all'}),/<meter min="0" max="1" value="1"/);
});

test('downtime: estimated loss uses configured rates only',()=>{
 const none=downtimeMetrics(tickets,{});
 assert.equal(none.totalMinutes,120);assert.equal(none.estimatedLoss,0);assert.equal(none.ratesSet,false);
 const priced=downtimeMetrics(tickets,{POS:1000});
 assert.equal(priced.estimatedLoss,1500,'90 min of POS at ₱1,000/h');
 assert.equal(priced.unpriced,1,'Wet Stock has no rate');
 assert.deepEqual(priced.byClient.map(c=>c.name),['UNIOIL','ARAMCO']);
 assert.equal(responseMetrics(tickets).avgResponse,2*H);
});

test('periods and formatting',()=>{
 assert.equal(inPeriod(rows,periodRange('7d',{now:NOW})).length,3);
 assert.equal(inPeriod(rows,periodRange('all')).length,5);
 assert.equal(periodRange('custom',{from:'2026-12-01',to:''}).to,null);
 assert.throws(()=>periodRange('custom',{from:'2026-12-05',to:'2026-12-01'}));
 assert.equal(fmtMinutes(90),'1h 30m');assert.equal(fmtMinutes(1500),'1d 1h');assert.equal(fmtHours(120),'2h');
 assert.equal(fmtPercent(0.965),'96.5%');assert.equal(fmtPercent(null),'—');assert.equal(fmtPeso(16200),'₱16,200.00');
});

test('technician analytics parsing and the revised Technicians tab',()=>{
 assert.throws(()=>parseTechnicianAnalytics({contract:'x'},ws));
 const data=parseTechnicianAnalytics({contract:'fueltrans-technician-analytics-v1',workspaceId:ws,activeL1:1,activeL2:0,unassignedActive:1,
  groups:[{group:'L1 Engineer',people:2,claims:10,claimsL1:10,claimsL2:0,resolutions:6,escalations:2,active:1},{group:'Call Center Agent',people:1,claims:0,resolutions:4}],
  people:[{userId:'u',name:'<Lia>',group:'L1 Engineer',claims:10,resolutions:6}]},ws);
 const html=renderTechnicians(data,{h,response:{avgResponse:H,responded:3}});
 assert.match(html,/<b>L1 Engineers<\/b> claim the most tickets \(100% of claims\) and <b>L1 Engineers<\/b> resolve the most \(60% of resolutions\)/);
 assert.match(html,/<b>1<\/b> active ticket, L2 engineers <b>0<\/b>, and <b>1<\/b> active ticket is unclaimed/);
 assert.match(html,/Call Center Agent/);assert.match(html,/&lt;Lia&gt;/);
 assert.match(renderTechnicians(null,{h,response:{},error:'internal only'}),/Technician analytics unavailable/);
});

test('audit feed shows readable transitions and names, never raw objects',()=>{
 const events=[
  {id:3,ticket_id:'1',actor_user_id:'a1',event_type:'ticket.status_changed',before_state:{status:'Under L1 Review'},after_state:{status:'Resolved'},recorded_at:iso(NOW)},
  {id:2,ticket_id:'1',actor_user_id:'a1',event_type:'ticket.assignment_changed',before_state:{assigned_l1:null,assigned_l2:null},after_state:{assigned_l1:'a1',assigned_l2:null},recorded_at:iso(NOW-H)},
  {id:1,ticket_id:'1',actor_user_id:null,event_type:'ticket.created',before_state:null,after_state:{status:'Open'},recorded_at:iso(NOW-2*H)}
 ];
 const feed=auditFeed(events,{tickets:new Map(tickets.map(t=>[t.id,t])),people:new Map([['a1','Lia One']])});
 assert.deepEqual(feed.map(e=>[e.title,e.detail]),[['Ticket Resolved','Under L1 Review → Resolved'],['Assigned L1 changed','Unassigned → Lia One'],['Ticket Created','T1']]);
 assert.equal(feed[2].actor,'System');
 assert.ok(!JSON.stringify(feed).includes('[object Object]'));
 assert.equal(auditFeed(events,{filter:'assignment'}).length,1);
});

test('charts are SVG with accessible labels and escaped text',()=>{
 const bars=barChart([{name:'<POS>',value:3},{name:'Both',value:1}],{h});
 assert.match(bars,/^<svg class="aa-chart" viewBox="0 0 640 260" role="img" aria-label="&lt;POS&gt; 3, Both 1">/);
 assert.doesNotMatch(bars,/style=/,'no inline styles (CSP)');
 assert.match(barChart([],{h}),/No data recorded/);
 assert.match(pieChart([{name:'Closed',value:109,color:'#22a06b'},{name:'Active',value:4,color:'#4f8ef7'}],{h}),/Closed: 109[\s\S]*Active: 4/);
});

test('tabs, export and wiring match the original portal',()=>{
 assert.deepEqual(ANALYTICS_TABS.map(t=>t[1]),['Executive','Analytics','Lifecycle','Client','Downtime','Technicians','Audit Trail','Export']);
 assert.match(renderTabs('executive',{h}),/aria-selected="true" data-aa-tab="executive"/);
 const exp=renderExport({period:'all',from:'',to:'',lifecycleClient:'',summaryClient:''},{h,canExport:true});
 for(const text of ['Export Reports','Full Export Access','All Time','Last 12 Months','Custom Range','Full Ticket Lifecycle','EXCEL','Client Summary','PDF','Export Client Lifecycle (.xlsx)','Export Client Summary',"Each file contains one company's data only.",'Lifecycle scope: no client selected · All Time'])
  assert.ok(exp.includes(h(text))||exp.includes(text),text);
 assert.match(exp,/data-aa-export="lifecycle" disabled/,'one client at a time');
 const app=read('../fueltrans/app.js');
 assert.match(app,/\['reports','Analytics & Audit','▥'\]/);assert.doesNotMatch(app,/\['users','Users & Roles','♙'\]/);assert.match(app,/\['audit','Audit Logs','☰'\]/);
 assert.match(app,/buildLifecycleExportWorkbook\(rows,\{client,workspaceId:aaData01\.workspaceId/);
 assert.match(app,/clientRows=rows\.filter\(row=>String\(row\.client_code\|\|''\)\.toUpperCase\(\)===client\)/,'PDF gets one client only');
 assert.match(app,/Create invite link<\/button>/);assert.match(app,/<button type="submit" disabled aria-describedby="ft-invite01-note">/,'invite links wait for the backend');
 assert.match(read('../fueltrans-native.js'),/analytics-audit01\.css/);
 const client=read('../fueltrans/supabase-client.js');
 assert.match(client,/ANALYTICS_RPC01/);assert.match(client,/Unexpected analytics request\./);
});

test('analytics migration: server-side claims/resolutions by engineer type and audited rates',()=>{
 const sql=read('../../supabase/migrations/20261205110000_cp_ft_analytics_01_analytics_audit.sql');
 assert.match(sql,/public\.fueltrans_technician_analytics_v1/);
 assert.match(sql,/when 'global_l1_support' then 'L1 Engineer'/);assert.match(sql,/when 'call_center_specialist' then 'Call Center Agent'/);
 assert.match(sql,/'downtime_rates_updated'/);
 assert.match(sql,/Only FuelTrans administrators can set downtime cost rates/);
 assert.match(sql,/revoke all on private\.fueltrans_analytics_settings from public, anon, authenticated/);
 const manifest=JSON.parse(read('../../supabase/migration-source-manifest.json'));
 assert.ok(manifest.forward_migrations.some(m=>m.file==='20261205110000_cp_ft_analytics_01_analytics_audit.sql'));
});
