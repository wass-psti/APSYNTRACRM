import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {chromium} from 'playwright';

const root=process.cwd();
const artifacts=join(root,'.tmp','fueltrans-create-ticket');await mkdir(artifacts,{recursive:true});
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
mountFuelTrans(root,{workspaceId:'${workspace}',route:'create-ticket',base:'#/boards/fixture/fueltrans'});`;
const browser=await chromium.launch({headless:true,...(process.env.FUELTRANS_TEST_BROWSER?{executablePath:process.env.FUELTRANS_TEST_BROWSER}:{})});
const page=await browser.newPage({viewport:{width:1200,height:860},serviceWorkers:'block'});
const pageErrors=[];
page.on('pageerror',e=>pageErrors.push(e.message));
await page.route('http://localhost/**',async route=>{
 const url=new URL(route.request().url());
 let body,contentType;
 if(url.pathname==='/fixture'){body=html;contentType='text/html';}
 else if(url.pathname==='/fixture-boot.js'){body=boot;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/supabase-client.js'){body=mockClient;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/storage-client.js'){body=mockStorage;contentType='application/javascript';}
 else if(url.pathname==='/frontend/apsyntra-logo.webp'){body=Buffer.from('');contentType='image/webp';}
 else if(url.pathname.startsWith('/frontend/')){
  const file=join(root,url.pathname.slice(1));
  body=await readFile(file);
  contentType=extname(file)==='.png'?'image/png':extname(file)==='.css'?'text/css':'application/javascript';
 }else{throw Error('Unexpected fixture request: '+url.pathname);}
 await route.fulfill({status:200,body,contentType});
});
try {
 await page.goto('http://localhost/fixture');
 const pick=selector=>page.locator('#fixture '+selector);
 const step=async index=>{await pick(`#source-step-progress [data-go-step="${index}"]`).click();assert.equal(await pick(`[data-create-stage="${index}"]:visible`).count(),1);};
 // CP-FT-CREATE-33: Category is a dropdown; System Type and Priority keep their
 // choice buttons over a hidden <select>.
 const choose=async(field,value)=>field==='category'
  ?pick('select[name=category]').selectOption(value)
  :pick(`[data-choice-field="${field}"][data-choice-value="${value}"]`).click();
 const gate=async enabled=>{
  assert.equal(await pick('#create-submit').isEnabled(),enabled);
  const color=await pick('#create-submit').evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.equal(['rgb(21, 128, 61)','rgb(22, 101, 52)'].includes(color),enabled,'only a valid submission is green');
 };
 await pick('#ticket-form').waitFor();
 assert.equal(await pick('[data-create-stage]').count(),3);
 assert.equal(await pick('#source-step-progress button').count(),3);
 assert.equal(await pick('[data-go-step]').count(),3);
 assert.equal(await pick('.source-create-panel details, .source-create-panel summary, [name=handoverFlag], [name=contactName], [name=contactPhone], [name=errorCode], .source-step-shortcuts').count(),0);
 assert.deepEqual(await pick('#source-step-progress button').allTextContents(),['1Client & Location','2Classification','3Issue Details']);
 for(const client of ['UNIOIL','ARAMCO','REPHIL','PETRON']){
  const logo=pick(`img[alt="${client} logo"]`);
  await logo.waitFor();
  assert.equal(await logo.evaluate(img=>img.complete&&img.naturalWidth>0),true,client+' logo loaded');
 }
 // Empty inputs must never block Back, Continue, or any progress indicator.
 await pick('#create-next').click();
 assert.equal(await pick('[data-create-stage="1"]:visible').count(),1);
 await pick('#create-next').click();
 assert.equal(await pick('[data-create-stage="2"]:visible').count(),1);
 await gate(false);
 await pick('#create-back').click();
 assert.equal(await pick('[data-create-stage="1"]:visible').count(),1);
 for(const index of [2,0,1,0,2])await step(index);
 assert.equal(await page.evaluate(()=>globalThis.__duplicateChecks||0),0,'navigation makes no duplicate requests');
 await pick('#source-step-progress [data-go-step="0"]').focus();
 await page.keyboard.press('Enter');
 assert.equal(await pick('[data-create-stage="0"]:visible').count(),1,'keyboard step navigation');
 await page.screenshot({path:join(artifacts,'step-1-desktop.png'),fullPage:true});
 await pick('[data-client-choice="UNIOIL"]').click();
 const manualStation=pick('input[name=stationId]');
 assert.equal(await manualStation.isVisible(),true,'manual station entry is visible');
 assert.equal(await pick('select[name=stationId]').isVisible(),false,'the unavailable registry picker stays hidden');
 await manualStation.fill('UNI-001');
 await pick('[name=stationName]').fill('Airport Road');
 await step(1);
 await choose('category','Station Assistance');await choose('systemType','POS');await choose('priority','Medium');
 await pick('[name=impactLevel]').selectOption('Minor Degradation');
 await page.screenshot({path:join(artifacts,'step-2-desktop.png'),fullPage:true});
 await step(2);
 await pick('[name=title]').fill('Terminal cannot connect');
 await pick('[name=description]').fill('The POS terminal cannot connect after restarting.');
 await gate(false);
 await pick('[name=reportingChannel]').selectOption('Phone Call');
 await gate(true);
 await pick('[name=description]').fill('Too short');await gate(false);
 await pick('[name=description]').fill(' '.repeat(25));await gate(false);
 await pick('[name=description]').fill('The POS terminal cannot connect after restarting.');await gate(true);
 // Revisit each earlier required field and prove that editing it invalidates Submit.
 for(const [index,name,value] of [[0,'client','UNIOIL'],[0,'stationId','UNI-001'],[0,'stationName','Airport Road'],[1,'category','Station Assistance'],[1,'systemType','POS'],[1,'priority','Medium'],[1,'impactLevel','Minor Degradation'],[2,'title','Terminal cannot connect'],[2,'reportingChannel','Phone Call']]){
  await step(index);
  const field=name==='stationId'?manualStation:pick(`[name="${name}"]`);
  await field.evaluate(el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await step(2);await gate(false);
  await step(index);
  await field.evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));},value);
  await step(2);await gate(true);
 }
 await step(1);await choose('priority','Critical');
 await step(2);await gate(false);
 await step(1);
 await pick('[name=escalationJustification]').fill('All station transactions have stopped.');
 await pick('[name=affectedTransactions]').fill('0');
 await step(2);await gate(false);
 await step(1);await pick('[name=affectedTransactions]').fill('12');
 await step(2);await gate(true);
 // Attachment constraints remain part of submission preflight.
 await pick('#create-evidence-files').setInputFiles({name:'invalid.exe',mimeType:'application/octet-stream',buffer:Buffer.from('invalid')});await gate(false);
 assert.equal(await pick('#create-evidence-files').getAttribute('aria-invalid'),'true');
 await pick('#create-evidence-files').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('sample')});
 await gate(true);
 assert.equal(await pick('#create-evidence-files').getAttribute('aria-invalid'),null);
 assert.match(await pick('#create-evidence-status').textContent(),/6 bytes/);
 await pick('#create-evidence-files').setInputFiles([]);await gate(true);
 // Values persist across freely navigable stages without draft storage.
 await step(1);assert.equal(await pick('[name=category]').inputValue(),'Station Assistance');
 await step(0);assert.equal(await pick('[name=stationName]').inputValue(),'Airport Road');
 await step(2);await gate(true);
 assert.equal(await page.evaluate(()=>globalThis.__draft??null),null,'no hidden draft writes');
 await page.screenshot({path:join(artifacts,'step-3-ready-desktop.png'),fullPage:true});
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const width of [1440,1024,834,768,390,320]){
   await page.setViewportSize({width,height:900});
   for(const index of [0,1,2]){
    await step(index);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${theme} step ${index+1}, ${width}px overflow`);
    const metrics=await pick('.source-create-panel').evaluate(el=>({width:el.getBoundingClientRect().width,scroll:el.scrollWidth,client:el.clientWidth,background:getComputedStyle(el).backgroundColor}));
    assert.ok(metrics.scroll<=metrics.client+1,`${theme} step ${index+1}, ${width}px panel overflow`);
    assert.equal(metrics.background,theme==='dark'?'rgb(27, 38, 56)':'rgb(252, 252, 255)');
    const labels=await pick('#source-step-progress').evaluate(list=>{
     return [...list.querySelectorAll('button span:last-child')].map(label=>{
      const range=document.createRange();
      range.selectNodeContents(label);
      const text=range.getBoundingClientRect();
      const button=label.closest('button').getBoundingClientRect();
      return {name:label.textContent,lines:range.getClientRects().length,fits:text.left>=button.left-1&&text.right<=button.right+1};
     });
    });
    for(const label of labels){
     assert.equal(label.lines,1,`${theme} ${width}px: ${label.name} stays on one line`);
     assert.ok(label.fits,`${theme} ${width}px: ${label.name} fits inside its step`);
    }
    if(width===390)await page.screenshot({path:join(artifacts,`step-${index+1}-${theme}-mobile.png`),fullPage:true});
   }
  }
 }
 await page.setViewportSize({width:1200,height:860});
 await page.evaluate(()=>document.documentElement.dataset.theme='light');
 await step(2);
 // Duplicate-check failure must never bypass backend preflight or create a row.
 await page.evaluate(()=>globalThis.__duplicateFailure=true);
 await pick('#create-submit').click();
 await pick('#feedback').filter({hasText:'Duplicate lookup unavailable'}).waitFor();
 assert.equal(await page.evaluate(()=>globalThis.__created?.length||0),0);
 await gate(true);
 await page.evaluate(()=>globalThis.__duplicateFailure=false);
 await pick('#create-submit').click();
 await page.waitForFunction(()=>globalThis.__created?.length===1);
 const created=await page.evaluate(()=>globalThis.__created[0]);
 assert.equal(created.ticket_number,null,'database still allocates ticket reference');
 assert.equal(created.payload.category,'Station Assistance');
 assert.equal(created.payload.priorityLevel,'Critical');
 assert.equal(created.payload.handoverFlag,false);
 assert.equal(created.payload.handoverFlaggedAt,null);
 assert.equal(created.payload.reportingChannel,'Phone Call');
 // CP-FT-CREATE-33 withdrew Affected Terminals / Lanes from the form; the payload
 // path stays for tickets that already carry it, so it must not reappear here.
 for(const value of ['Est. Affected Transactions: 12'])assert.ok(created.payload.issueDetails.includes(value),value);
 assert.ok(!created.payload.issueDetails.includes('Affected Terminals/Lanes'),'no terminals metadata without the field');
 assert.deepEqual(pageErrors,[],'no browser errors');
 console.log('PASS: three steps, unrestricted empty/keyboard navigation, complete-form submit gating, critical/evidence constraints, absent legacy controls, in-form value persistence, all four logos, unchanged payload/preflight, and light/dark layouts at 1440/1024/834/768/390/320px. Fixture only; no live writes.');
} finally {
 await browser.close();
}
