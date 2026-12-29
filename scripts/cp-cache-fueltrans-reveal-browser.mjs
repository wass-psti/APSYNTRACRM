import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {chromium} from 'playwright';

const root=process.cwd();
const workspace='11111111-1111-4111-8111-111111111111';
const userId='22222222-2222-4222-8222-222222222222';
const ticketId='33333333-3333-4333-8333-333333333333';
const now='2026-11-23T02:10:00.000Z';
const sampleTicket={
 workspace_id:workspace,id:ticketId,ticket_number:'ARA-2026-027',
 client_code:'ARAMCO',created_by:userId,assigned_l1:null,assigned_l2:null,
 status:'Open',archived:false,created_at:now,updated_at:now,
 payload:{name:'Ghost Transaction',stationId:'1071B',stationName:'ARAMCO MARCELO GREEN',
 systemType:'POS',priorityLevel:'High',impactLevel:'Informational',
 issueDetails:'Test-only synthetic POS station transaction description.',
 reportingChannel:'Email or Message',reportingShift:'Shift B',
 operationalDate:'2026-11-23',handoverFlag:true,activity:[],updates:[]}
};
const resolved={...sampleTicket,id:'44444444-4444-4444-8444-444444444444',
 ticket_number:'ARA-2026-026',status:'Resolved',
 payload:{...sampleTicket.payload,name:'Resolved synthetic printer issue',handoverFlag:false}};
const source=await readFile(join(root,'frontend/fueltrans/app.js'),'utf8');
const importNames=[...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/supabase-client\.js'/g)]
 .flatMap(match=>match[1].split(',').map(x=>x.trim()));
const fixtures={workspace,userId,ticketId,now,sampleTicket,resolved};
const setup='const fixture='+JSON.stringify(fixtures)+';const member={workspace_id:fixture.workspace,user_id:fixture.userId,role:"admin",client_code:null,enabled:true,status:"active",display_name:"QA Engineer",email:"qa@example.test"};';
const implementations={
 verifiedUser:'async()=>({id:fixture.userId,email:"qa@example.test"})',
 select:'async table=>table==="fueltrans_memberships"?[member]:[]',
 countTickets:'async(_workspace,status)=>status==="Open"?1:status==="Resolved"?1:status==null?2:0',
 listTickets:'async query=>{const q=new URLSearchParams(query);const filter=q.get("status")||"";let rows=[fixture.sampleTicket,fixture.resolved];if(filter==="eq.Open")rows=[fixture.sampleTicket];if(filter==="eq.Resolved")rows=[fixture.resolved];if(q.has("payload->>handoverFlag"))rows=[fixture.sampleTicket];return {rows,totalRange:"0-"+(rows.length-1)+"/"+rows.length};}',
 readTicket:'async()=>fixture.sampleTicket',
 readCollection:'async()=>[]',
 readBugDraftState:'async()=>({revision:0,value:{items:[]}})',
 readSharedIssues:'async()=>[]',
 readTicketDraftState:'async()=>null',
 findActiveTicketDuplicates:'async()=>[]',
 readTrustedTicketHistory:'async()=>[]',
 readAllTicketsForSnapshot:'async()=>[fixture.sampleTicket,fixture.resolved]',
 countAllTicketsForSnapshot:'async()=>2',
 readFreshFuelTransMembership:'async()=>member'
};
implementations.select='async (table,query)=>{if(table==="fueltrans_memberships")return [member];if(table!=="fueltrans_tickets")return [];const q=new URLSearchParams(query);let rows=[fixture.sampleTicket,fixture.resolved];const client=q.get("client_code")?.slice(3);if(client)rows=rows.filter(t=>t.client_code===client);const search=q.get("payload->>stationId")||"";if(search.startsWith("ilike.*")){const term=search.slice(7,-1).toLowerCase();rows=rows.filter(t=>t.payload.stationId?.toLowerCase().includes(term));}return rows.map(t=>({id:t.id,workspace_id:t.workspace_id,client_code:t.client_code,ticket_number:t.ticket_number,status:t.status,updated_at:t.updated_at,station_id:t.payload.stationId,station_name:t.payload.stationName}));}';
implementations.insertTicket='async row=>{globalThis.__created??=[];globalThis.__created.push(row);return {...row,ticket_number:"UNI-2026-001"};}';
implementations.saveTicketDraftState='async (_workspace,_user,revision,draft)=>{globalThis.__draft=draft;return {revision:revision+1};}';
implementations.findActiveTicketDuplicates='async()=>{globalThis.__duplicateChecks=(globalThis.__duplicateChecks||0)+1;if(globalThis.__duplicateFailure)throw Error("Duplicate lookup unavailable");return [];}';
implementations.callStationRpc='async (name,payload)=>{if(name==="fueltrans_station_secret_v1"){globalThis.__secretReads=(globalThis.__secretReads||0)+1;if(globalThis.__secretDelay)await new Promise(r=>setTimeout(r,globalThis.__secretDelay));return {stationId:payload.p_station_id,password:"SYNTHETIC_REVEAL_PLACEHOLDER"}}if(name==="fueltrans_station_list_v1"){globalThis.__stationReads=(globalThis.__stationReads||0)+1;if(globalThis.__stationReads>1)await new Promise(r=>setTimeout(r,Number(globalThis.__stationDelay)||500));return {contract:"fueltrans-stations-v1",workspaceId:fixture.workspace,canEdit:true,canRevealSecrets:true,variables:[],stations:[{id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",workspaceId:fixture.workspace,network:"UNIOIL",siteId:"1234A",name:"Synthetic fixture station",anydeskPos:"",anydeskBos:"",hasPassword:true,deployment:{},revision:1,documents:[]}]}}throw Error("Unexpected station operation "+name)}';
const mockClient=setup+'\n'+[...new Set(importNames)].map(name=>
 'export const '+name+'='+ (implementations[name]||'async()=>{throw Error("Fixture mutation disabled: '+name+'")}')+';'
).join('\n');
const mockStorage='export const listEvidence=async()=>[];export const signedEvidenceUrl=async()=>"";export const uploadEvidence=async()=>{throw Error("Fixture upload disabled")};';
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><section id="fixture"></section><script type="module" src="/fixture-boot.js"></script></body></html>';
const boot=`import {mountFuelTrans} from '/frontend/fueltrans/app.js';
const host=document.querySelector('#fixture');
const shadow=host.attachShadow({mode:'open'});
for(const filename of ['styles.css','reference-design.css','operational-design02.css','station-design03.css','station-reconcile04.css','create-form33.css','layout39.css','client-brand39.css','shell46.css']){
 const link=document.createElement('link');link.rel='stylesheet';link.href='/frontend/fueltrans/'+filename;shadow.append(link);
}
const root=document.createElement('div');shadow.append(root);
mountFuelTrans(root,{workspaceId:'${workspace}',route:'station-history',base:'#/boards/fixture/fueltrans'});`;
const browser=await chromium.launch({headless:true,...(process.env.FUELTRANS_TEST_BROWSER?{executablePath:process.env.FUELTRANS_TEST_BROWSER}:{})});
const page=await browser.newPage({viewport:{width:1200,height:860},serviceWorkers:'block'});
const pageErrors=[];
page.on('pageerror',e=>pageErrors.push(e.message));
await page.route('**/*',async route=>{
 const url=new URL(route.request().url());
 if(url.origin!=='http://localhost')return route.abort();
 let body,contentType;
 if(url.pathname==='/fixture'){body=html;contentType='text/html';}
 else if(url.pathname==='/fixture-boot.js'){body=boot;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/app.js'){body=source;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/supabase-client.js'){body=mockClient;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/storage-client.js'){body=mockStorage;contentType='application/javascript';}
 else if(url.pathname==='/frontend/apsyntra-logo.webp'){body=Buffer.from('');contentType='image/webp';}
 else if(url.pathname.startsWith('/frontend/')){
  const file=join(root,url.pathname.slice(1));
  body=await readFile(file);
  contentType=extname(file)==='.png'?'image/png':extname(file)==='.webp'?'image/webp':extname(file)==='.css'?'text/css':'application/javascript';
 }else{throw Error('Unexpected fixture request: '+url.pathname);}
 await route.fulfill({status:200,body,contentType});
});
try {
 await page.goto('http://localhost/fixture');
 const pick=selector=>page.locator('#fixture '+selector);
 await pick('.sm-secret').waitFor();
 assert.equal(await pick('.sm-secret').textContent(),'•••••••••');
 await pick('[data-sm=reveal]').click();
 await pick('.sm-secret.is-shown').waitFor();
 assert.equal(await pick('.sm-secret').textContent(),'SYNTHETIC_REVEAL_PLACEHOLDER');
 await pick('.ft-navigation a[href$="/tickets"]').click();
 await page.evaluate(()=>globalThis.__navigationStart=performance.now());
 await pick('.ft-navigation a[href$="/station-history"]').click();
 await pick('.ft-stale-view01 .sm-secret').waitFor({timeout:1000});
 const stale=await pick('.ft-stale-view01 .sm-secret').textContent();
 const staleMs=await page.evaluate(()=>performance.now()-globalThis.__navigationStart);
 const mode=process.env.EXPECT_BASELINE==='1'?'baseline':'candidate';

 assert.equal(stale==='SYNTHETIC_REVEAL_PLACEHOLDER',mode==='baseline');
 await pick('.sm-secret').waitFor();
 await page.waitForFunction(()=>!document.querySelector('#fixture')?.shadowRoot?.querySelector('.ft-stale-view01'));
 assert.equal(await pick('.sm-secret').textContent(),'•••••••••');
 const freshMs=await page.evaluate(()=>performance.now()-globalThis.__navigationStart);
 assert.equal(await page.evaluate(()=>globalThis.__secretReads),1);
 console.log(JSON.stringify({mode,staleReveal:stale==='SYNTHETIC_REVEAL_PLACEHOLDER',stalePresent:Boolean(stale),secretReads:await page.evaluate(()=>globalThis.__secretReads),stationReads:await page.evaluate(()=>globalThis.__stationReads),staleMs:+staleMs.toFixed(2),freshMs:+freshMs.toFixed(2)}));
 if(mode==='candidate'&&process.env.BENCH_ONLY!=='1'){
  // A direct reveal and hide still use the original signed RPC exactly once.
  await pick('[data-sm=reveal]').click();
  await pick('.sm-secret.is-shown').waitFor();
  await pick('[data-sm=reveal]').click();
  assert.equal(await pick('.sm-secret').textContent(),'•••••••••');
  assert.equal(await page.evaluate(()=>globalThis.__secretReads),2);
  await page.clock.install();
  await pick('[data-sm=reveal]').click();
  await pick('.sm-secret.is-shown').waitFor();
  await page.clock.fastForward(31000);
  assert.equal(await pick('.sm-secret').textContent(),'•••••••••');
  // An earlier reveal read may finish after navigating away and coming back.
  await page.evaluate(()=>{globalThis.__secretDelay=1500;globalThis.__stationDelay=200;});
  await pick('[data-sm=reveal]').click();
  await pick('.ft-navigation a[href$="/tickets"]').click();
  await pick('.ft-navigation a[href$="/station-history"]').click();
  await page.waitForFunction(()=>!document.querySelector('#fixture')?.shadowRoot?.querySelector('.ft-stale-view01')&&document.querySelector('#fixture')?.shadowRoot?.querySelector('.sm-secret'));
  await page.clock.fastForward(2000);
  assert.equal(await pick('.sm-secret').textContent(),'•••••••••');
  assert.equal(await pick('.sm-secret.is-shown').count(),0);
  console.log('Direct reveal/hide, expiry and obsolete delayed response passed.');
 }
 assert.equal(pageErrors.length,0,pageErrors.join('; '));
}finally{await browser.close();}
