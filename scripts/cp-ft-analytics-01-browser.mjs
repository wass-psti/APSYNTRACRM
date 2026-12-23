// CP-FT-ANALYTICS-01 browser acceptance: FuelTrans Analytics & Audit (eight tabs),
// both exports, and the Users & Roles client-company access panel, against a
// deterministic ticket/event fixture and in-memory analytics functions.
//   CHROME_PATH=/path/to/chrome node scripts/cp-ft-analytics-01-browser.mjs [screenshot-dir] [--dark]
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {chromium} from 'playwright';

const root=process.cwd();
const shots=process.argv.find((a,i)=>i>1&&!a.startsWith('--'))||'';
const dark=process.argv.includes('--dark');
const workspace='11111111-1111-4111-8111-111111111111';
const userId='22222222-2222-4222-8222-222222222222';
const source=await readFile(join(root,'frontend/fueltrans/app.js'),'utf8');
const importNames=[...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/supabase-client\.js'/g)].flatMap(m=>m[1].split(',').map(x=>x.trim()));
// Fixture: 113 tickets (83 UNIOIL, 30 ARAMCO); 4 still active; a mix of priorities, systems and downtime.
const setup=`const fixture=${JSON.stringify({workspace,userId})};
const NOW=Date.now(),H=3600000,D=24*H;
const member={workspace_id:fixture.workspace,user_id:fixture.userId,role:"admin",client_code:null,enabled:true,status:"active",display_name:"QA Admin",email:"qa@example.test"};
const L1='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',L2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const systems=['POS','POS','POS','POS','POS','POS','POS','POS','POS','POS','POS','POS','Both','Wet Stock'];
const priorities=['Medium','Medium','Medium','Low','High','High','Medium','Medium','Low','Critical'];
const tickets=[];
for(let i=0;i<113;i++){
 const client=i<83?'UNIOIL':'ARAMCO',open=[0,1,2,90].includes(i);
 const created=NOW-(i<3?3*D+18*H:i===90?12*D+23*H:(i%40+1)*D+(i%7)*H);
 const p={name:['offline POS','Price change','POS hang up','Network connection problem','Cant print receipt','Ghost Transaction'][i%6],createdAt:new Date(created).toISOString(),
  systemType:systems[i%systems.length],priorityLevel:open&&i===90?'Critical':open&&i===1?'High':priorities[i%priorities.length],stationId:i%9===0?'1010B':'S'+(i%5),stationName:'Station '+(i%5)};
 if(!open){p.l1ResponseDate=new Date(created+(i%5+1)*H).toISOString();p.closureDate=new Date(created+(i%6+2)*H*6).toISOString();}
 if(i%10===0)p.downtimeMinutes=30+i;
 tickets.push({workspace_id:fixture.workspace,id:'t'+i,ticket_number:(client==='UNIOIL'?'UNI':'ARA')+'-2026-'+String(i).padStart(3,'0'),client_code:client,
  status:open?(i===2?'Under L1 Review':'Open'):'Resolved',archived:false,assigned_l1:open&&i!==2?null:L1,assigned_l2:i%25===0?L2:null,payload:p,created_at:p.createdAt});
}
tickets.push({workspace_id:fixture.workspace,id:'arch',ticket_number:'UNI-2026-999',client_code:'UNIOIL',status:'Resolved',archived:true,payload:{name:'Archived',createdAt:new Date(NOW-D).toISOString()},created_at:new Date(NOW-D).toISOString()});
const events=[];let eid=1000;
for(const t of tickets.slice(0,30)){
 events.push({id:eid--,workspace_id:fixture.workspace,ticket_id:t.id,actor_user_id:fixture.userId,event_type:'ticket.created',before_state:null,after_state:{status:'Open'},recorded_at:t.created_at});
 if(t.status==='Resolved'){
  events.push({id:eid--,workspace_id:fixture.workspace,ticket_id:t.id,actor_user_id:L1,event_type:'ticket.assignment_changed',before_state:{status:'Open',assigned_l1:null},after_state:{status:'Under L1 Review',assigned_l1:L1},recorded_at:t.payload.l1ResponseDate});
  events.push({id:eid--,workspace_id:fixture.workspace,ticket_id:t.id,actor_user_id:L1,event_type:'ticket.status_changed',before_state:{status:'Under L1 Review'},after_state:{status:'Resolved'},recorded_at:t.payload.closureDate});
 }
}
events.sort((a,b)=>Date.parse(b.recorded_at)-Date.parse(a.recorded_at));
const db={calls:[],rates:{rates:{},revision:0},stations:[],downloads:[]};globalThis.__aa=db;
const memberships=[member,{workspace_id:fixture.workspace,user_id:L1,display_name:'Lia One',email:'l1@example.test',role:'global_l1_support',client_code:null,status:'active',enabled:true},
 {workspace_id:fixture.workspace,user_id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',display_name:'Uni Client',email:'ops@unioil.example',role:'unioil',client_code:'UNIOIL',status:'active',enabled:true}];
async function station(name,p){db.calls.push(name);if(name==='fueltrans_station_list_v1')return {contract:'fueltrans-stations-v1',workspaceId:fixture.workspace,canEdit:true,canRevealSecrets:true,variables:null,variablesRevision:0,stations:db.stations};throw Error('unexpected '+name);}
async function analytics(name,p){
 db.calls.push(name);await new Promise(r=>setTimeout(r,30));
 if(name==='fueltrans_technician_analytics_v1')return {contract:'fueltrans-technician-analytics-v1',workspaceId:fixture.workspace,activeL1:1,activeL2:0,unassignedActive:3,
  groups:[{group:'L1 Engineer',people:1,claims:107,claimsL1:107,claimsL2:0,resolutions:96,escalations:5,active:1},{group:'L2 Engineer',people:1,claims:5,claimsL1:0,claimsL2:5,resolutions:5,escalations:0,active:0},{group:'Call Center Agent',people:2,claims:0,claimsL1:0,claimsL2:0,resolutions:8,escalations:0,active:0}],
  people:[{userId:L1,name:'Lia One',group:'L1 Engineer',claims:107,claimsL1:107,claimsL2:0,resolutions:96,escalations:5,active:1},{userId:L2,name:'Leo Two',group:'L2 Engineer',claims:5,claimsL1:0,claimsL2:5,resolutions:5,escalations:0,active:0}]};
 if(name==='fueltrans_downtime_rates_v1')return {contract:'fueltrans-downtime-rates-v1',workspaceId:fixture.workspace,rates:db.rates.rates,revision:db.rates.revision,canEdit:true};
 if(name==='fueltrans_downtime_rates_save_v1'){if(p.p_expected_revision!==db.rates.revision)throw Error('stale');db.rates={rates:p.p_rates,revision:db.rates.revision+1};return {rates:db.rates.rates,revision:db.rates.revision};}
 throw Error('unexpected '+name);
}`;
const implementations={
 verifiedUser:'async()=>({id:fixture.userId,email:"qa@example.test"})',
 select:'async table=>table==="fueltrans_memberships"?[member]:[]',
 countTickets:'async()=>0',listTickets:'async()=>({rows:[],totalRange:"*/0"})',
 readCollection:'async table=>table==="fueltrans_memberships"?memberships:[]',
 readBugDraftState:'async()=>({revision:0,value:{items:[]}})',readSharedIssues:'async()=>[]',readTicketDraftState:'async()=>null',
 readFreshFuelTransMembership:'async()=>member',
 countAllTicketsForSnapshot:'async()=>tickets.length',
 readAllTicketsForSnapshot:'async(ws,offset,limit)=>tickets.slice(offset,offset+limit)',
 readRecentTicketEvents:'async()=>{db.calls.push("events");return events;}',
 callStationRpc:'station',callAnalyticsRpc:'analytics'
};
const mockClient=setup+'\n'+[...new Set(importNames)].map(name=>'export const '+name+'='+(implementations[name]||'async()=>{throw Error("Fixture call disabled: '+name+'")}')+';').join('\n');
const html=`<!doctype html><html lang="en" data-aps-monday-theme="${dark?'dark':'light'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><section id="fixture"></section><script type="module" src="/fixture-boot.js"></script></body></html>`;
const boot=`${dark?"import {startDarkAdapter} from '/frontend/dark-adapter.js';startDarkAdapter(document,{cssHref:'/frontend/dark-adapter.css'});":''}
import {mountFuelTrans} from '/frontend/fueltrans/app.js';
const host=document.createElement('section');host.id='fixture';document.querySelector('#fixture').remove();
const shadow=host.attachShadow({mode:'open'});
for(const f of ['styles.css','reference-design.css','operational-design02.css','station-design03.css','station-reconcile04.css','queue-reference26.css','analytics-audit01.css']){const l=document.createElement('link');l.rel='stylesheet';l.href='/frontend/fueltrans/'+f;shadow.append(l);}
const root=document.createElement('div');root.className='ft-root';shadow.append(root);document.body.append(host);
location.hash='#/boards/fixture/fueltrans/reports';
mountFuelTrans(root,{workspaceId:'${workspace}',route:'reports',base:'#/boards/fixture/fueltrans'});`;
const types={'.css':'text/css','.js':'application/javascript','.webp':'image/webp','.png':'image/png'};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,chromiumSandbox:false});
const context=await browser.newContext({viewport:{width:1500,height:1000},acceptDownloads:true});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
await page.route('http://localhost/**',async route=>{
 const url=new URL(route.request().url());let body,contentType;
 if(url.pathname==='/fixture'){body=html;contentType='text/html';}
 else if(url.pathname==='/fixture-boot.js'){body=boot;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/supabase-client.js'){body=mockClient;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/storage-client.js'){body='export const listEvidence=async()=>[];export const signedEvidenceUrl=async()=>"";export const uploadEvidence=async()=>{throw Error("disabled")};';contentType='application/javascript';}
 else if(url.pathname.startsWith('/frontend/')){const file=join(root,url.pathname.slice(1));body=await readFile(file);contentType=types[extname(file)]||'application/octet-stream';}
 else throw Error('Unexpected fixture request: '+url.pathname);
 await route.fulfill({status:200,body,contentType});
});
if(shots)await mkdir(shots,{recursive:true});
const suffix=dark?'-dark':'';
const shot=async name=>{if(shots)await page.screenshot({path:join(shots,name+suffix+'.png')});};
const pick=s=>page.locator('#fixture '+s);
const tab=async key=>{await pick(`[data-aa-tab="${key}"]`).click();await page.waitForTimeout(80);};
const cardValues=()=>pick('.aa-card').evaluateAll(cards=>cards.map(c=>[c.querySelector('.aa-card-top span').textContent,c.querySelector('strong').textContent,c.querySelector('small')?.textContent||'']));

await page.goto('http://localhost/fixture');
await pick('.aa-page').waitFor({timeout:15000});
assert.equal(await pick('.aa-head h1').textContent(),'Analytics & Audit');
assert.equal(await pick('.ft-toolbar-title').textContent(),'Analytics & Audit');
assert.equal(await pick('.ft-navigation a.active .ft-nav-text').textContent(),'Analytics & Audit');
assert.deepEqual(await pick('.aa-tab').allTextContents(),['Executive','Analytics','Lifecycle','Client','Downtime','Technicians','Audit Trail','Export']);
// Executive
const exec=await cardValues();
assert.deepEqual(exec.map(c=>c[0]),['Today','This Week','This Month','Critical/High']);
assert.equal(exec[3][1],'2');assert.match(exec[3][2],/1 Critical, 1 High · still active/);
assert.match(await pick('.aa-pie').getAttribute('aria-label'),/Closed 109, Active 4/);
assert.match(await pick('.aa-panel').nth(1).locator('svg').getAttribute('aria-label'),/POS \d+, Both \d+, Wet Stock \d+/);
assert.match(await pick('.aa-panel').nth(2).locator('svg').getAttribute('aria-label'),/UNIOIL 83, ARAMCO 30/,'archived ticket excluded');
await shot('01-executive');
// Analytics
await tab('analytics');
const an=await cardValues();
assert.deepEqual(an.slice(0,4).map(c=>[c[0],c[1]]).slice(0,3),[['Total Tickets','113'],['Open Tickets','4'],['Critical Active','1']]);
assert.equal(an[4][1],'96.5%','closure rate');
assert.match(await pick('.aa-panel').nth(0).locator('svg').getAttribute('aria-label'),/Open 3, Under L1 Review 1, Escalated to L2 0, Under L2 Review 0, Resolved 109/);
assert.match(await pick('.aa-panel').nth(1).locator('svg').getAttribute('aria-label'),/Low \d+, Medium \d+, High \d+, Critical \d+/);
await shot('02-analytics');
// Lifecycle
await tab('lifecycle');
assert.equal(await pick('.aa-table tbody tr').count(),50);
assert.match(await pick('.aa-more').textContent(),/Showing 50 of 113 tickets/);
const first=await pick('.aa-table tbody tr').first().locator('td').allTextContents();
assert.match(first[0],/UNI-2026-080/,'newest first');assert.equal(first[2],'Closed');
const openRow=await pick('.aa-table tbody tr',).filter({hasText:'UNI-2026-000'}).locator('td').allTextContents();
assert.equal(openRow[2],'Open');assert.equal(openRow[4],'Pending','no response recorded yet');
assert.ok(await pick('.aa-table td.aa-red').count()>=1,'old active ticket age flagged red');
await pick('[data-aa-more]').click();
assert.equal(await pick('.aa-table tbody tr').count(),100);
await shot('03-lifecycle');
// Client
await tab('client');
let cl=await cardValues();
assert.deepEqual(cl.map(c=>c[1]),['113',cl[1][1],cl[2][1]]);assert.match(cl[0][2],/109 closed/);assert.match(cl[2][2],/of 113 tickets/);
assert.match(await pick('.aa-panel').nth(1).textContent(),/No stations registered yet/,'top stations implemented, empty until stations exist');
await pick('#aa-client').selectOption('ARAMCO');await page.waitForTimeout(80);
cl=await cardValues();assert.equal(cl[0][1],'30');
await shot('04-client');
// Downtime + cost rates
await tab('downtime');
let dt=await cardValues();
assert.equal(dt[1][1],'₱0.00');assert.match(dt[1][2],/No cost rates set/);
await pick('[data-aa-rates-edit]').click();
await pick('.aa-rates input[data-system="POS"]').fill('1200');
await pick('.aa-rates button[type="submit"]').click();
await page.waitForFunction(()=>/Based on system type cost rates/.test(document.querySelector('#fixture').shadowRoot.querySelector('.aa-loss small')?.textContent||''));
dt=await cardValues();
assert.notEqual(dt[1][1],'₱0.00','estimated loss uses the saved rate');
assert.deepEqual(await page.evaluate(()=>globalThis.__aa.rates),{rates:{POS:1200},revision:1});
await shot('05-downtime');
// Technicians (revised: engineer types)
await tab('technicians');
await pick('.aa-callout').waitFor();
assert.match(await pick('.aa-callout').textContent(),/L1 Engineers.*claim the most tickets.*L1 Engineers.*resolve the most/s);
assert.deepEqual(await pick('.aa-panel').first().locator('tbody td:first-child').allTextContents(),['L1 Engineer','L2 Engineer','Call Center Agent']);
await shot('06-technicians');
// Audit trail
await tab('audit');
await pick('.aa-feed li').first().waitFor();
assert.match(await pick('.aa-count').textContent(),/\d+ events/);
assert.match(await pick('.aa-feed').textContent(),/Ticket Resolved.*Under L1 Review → Resolved/s);
assert.match(await pick('.aa-feed').textContent(),/Assigned L1 changed.*Unassigned → Lia One/s,'assignee names, not [object Object]');
await pick('#aa-audit-filter').selectOption('created');await page.waitForTimeout(60);
assert.ok((await pick('.aa-feed strong').allTextContents()).every(t=>t==='Ticket Created'));
await shot('07-audit');
// Export
await tab('export');
assert.ok(await pick('[data-aa-export="lifecycle"]').isDisabled(),'export waits for a client');
await pick('[data-aa-period="30d"]').click();
await pick('#aa-lifecycle-client').selectOption('UNIOIL');
assert.match(await pick('.aa-scope').textContent(),/Lifecycle scope: UNIOIL · Last 30 Days/);
const [xlsx]=await Promise.all([page.waitForEvent('download'),pick('[data-aa-export="lifecycle"]').click()]);
assert.match(xlsx.suggestedFilename(),/^fueltrans-unioil-lifecycle-30d-\d{4}-\d{2}-\d{2}\.xlsx$/);
const bytes=await readFile(await xlsx.path());assert.equal(bytes.subarray(0,2).toString(),'PK','valid XLSX zip');
await pick('#aa-summary-client').selectOption('ARAMCO');
const [pdf]=await Promise.all([page.waitForEvent('download',{timeout:30000}),pick('[data-aa-export="summary"]').click()]);
assert.match(pdf.suggestedFilename(),/^fueltrans-aramco-summary-30d-\d{4}-\d{2}-\d{2}\.pdf$/);
const pdfBytes=await readFile(await pdf.path());assert.equal(pdfBytes.subarray(0,4).toString(),'%PDF');
await pick('[data-aa-period="custom"]').click();
assert.equal(await pick('#aa-from').count(),1);
await shot('08-export');
// Users & Roles: client-company access panel (frontend only).
await pick('.ft-navigation a[href$="/users"]').click();
await pick('.ft-invite01').waitFor();
assert.equal(await pick('.ft-toolbar-title').textContent(),'Users & Roles');
assert.ok(await pick('#ft-client-invite01 button[type="submit"]').isDisabled(),'invite link creation waits for the backend');
assert.match(await pick('.ft-invite01').textContent(),/Uni Client.*UNIOIL.*active/s);
await shot('09-users-roles');
assert.deepEqual(errors,[]);
await browser.close();
console.log('CP-FT-ANALYTICS-01 browser acceptance'+(dark?' (dark)':'')+': PASS');
