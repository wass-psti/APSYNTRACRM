import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {chromium} from 'playwright';

const root=process.cwd();
const workspace='11111111-1111-4111-8111-111111111111';
const userId='22222222-2222-4222-8222-222222222222';
const ticketId='33333333-3333-4333-8333-333333333333';
const now='2026-12-01T04:00:00.000Z';
const sampleTicket={
 workspace_id:workspace,id:ticketId,ticket_number:'ARA-2026-027',
 client_code:'ARAMCO',created_by:userId,assigned_l1:null,assigned_l2:null,
 status:'Open',archived:false,created_at:now,updated_at:now,
 payload:{name:'Synthetic POS issue',stationId:'1071B',stationName:'ARAMCO MARCELO GREEN',
  systemType:'POS',priorityLevel:'High',impactLevel:'Informational',
  issueDetails:'Test-only synthetic POS station transaction description.',
  reportingChannel:'Email or Message',reportingShift:'Shift A',
  operationalDate:'2026-12-01',handoverFlag:false,activity:[],updates:[]}
};
const source=await readFile(join(root,'frontend/fueltrans/app.js'),'utf8');
const importNames=[...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/supabase-client\.js'/g)]
 .flatMap(match=>match[1].split(',').map(x=>x.trim()));
const fixtures={workspace,userId,ticketId,now,sampleTicket};
const setup='const fixture='+JSON.stringify(fixtures)+';const member={workspace_id:fixture.workspace,user_id:fixture.userId,role:"admin",client_code:null,enabled:true,status:"active",display_name:"QA Engineer",email:"qa@example.test"};';
const implementations={
 verifiedUser:'async()=>({id:fixture.userId,email:"qa@example.test"})',
 select:'async(table)=>table==="fueltrans_memberships"?[member]:[]',
 countTickets:'async()=>1',
 listTickets:'async()=>({rows:[fixture.sampleTicket],totalRange:"0-0/1"})',
 readTicket:'async()=>fixture.sampleTicket',
 readCollection:'async()=>[]',
 readBugDraftState:'async()=>({revision:0,value:{items:[]}})',
 readSharedIssues:'async()=>[]',
 readTicketDraftState:'async()=>null',
 findActiveTicketDuplicates:'async()=>[]',
 readTrustedTicketHistory:'async()=>[]',
 readAllTicketsForSnapshot:'async()=>[fixture.sampleTicket]',
 countAllTicketsForSnapshot:'async()=>1',
 readFreshFuelTransMembership:'async()=>member'
};
implementations.select='async(table,query)=>{if(table==="fueltrans_memberships")return [member];if(table!=="fueltrans_tickets")return [];return [fixture.sampleTicket];}';
const mockClient=setup+'\n'+[...new Set(importNames)].map(name=>
 'export const '+name+'='+(implementations[name]||'async()=>{throw Error("Unexpected fixture call: '+name+'")}')+';'
).join('\n');
const mockStorage='export const listEvidence=async()=>[];export const signedEvidenceUrl=async()=>"";export const uploadEvidence=async()=>{throw Error("Fixture upload disabled")};';
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><section id="fixture"></section><script type="module" src="/fixture-boot.js"></script></body></html>';
const boot=`import {mountFuelTrans} from '/frontend/fueltrans/app.js';
const host=document.querySelector('#fixture');
const shadow=host.attachShadow({mode:'open'});
for(const filename of ['styles.css','reference-design.css','operational-design02.css','station-design03.css','station-reconcile04.css']){
 const link=document.createElement('link');link.rel='stylesheet';link.href='/frontend/fueltrans/'+filename;shadow.append(link);
}
const root=document.createElement('div');shadow.append(root);
mountFuelTrans(root,{workspaceId:'${workspace}',route:'dashboard',base:'#/boards/fixture/fueltrans'});`;
const executablePath=process.env.CHROME_BIN;
if(!executablePath)throw Error('CHROME_BIN must point to an installed Chromium executable.');
const browser=await chromium.launch({headless:true,executablePath});
try{
 const page=await browser.newPage({viewport:{width:1200,height:860},serviceWorkers:'block'});
 const pageErrors=[];
 page.on('pageerror',error=>pageErrors.push(error.message));
 await page.route('http://localhost/**',async route=>{
  const url=new URL(route.request().url());
  let body,contentType;
  if(url.pathname==='/fixture'){body=html;contentType='text/html';}
  else if(url.pathname==='/fixture-boot.js'){body=boot;contentType='application/javascript';}
  else if(url.pathname==='/frontend/fueltrans/supabase-client.js'){body=mockClient;contentType='application/javascript';}
  else if(url.pathname==='/frontend/fueltrans/storage-client.js'){body=mockStorage;contentType='application/javascript';}
  else if(url.pathname.startsWith('/frontend/')){
   const file=join(root,url.pathname.slice(1));
   body=await readFile(file);
   const extension=extname(file);
   contentType=extension==='.css'?'text/css':extension==='.webp'?'image/webp':'application/javascript';
  }else throw Error('Unexpected fixture request: '+url.pathname);
  await route.fulfill({status:200,body,contentType});
 });
 await page.goto('http://localhost/fixture');
 const pick=selector=>page.locator('#fixture '+selector);
 await pick('.ft-dashboard-grid').waitFor({timeout:10000});
 await pick('.ft-navigation a').filter({hasText:'Create Ticket'}).click();
 await pick('#ticket-form').waitFor();

 assert.equal(await pick('.source-step-progress li').count(),3,'progress indicator must have exactly three steps');
 assert.equal(await pick('[data-create-stage]').count(),3,'form must expose exactly three stages');
 assert.equal(await pick('.source-step-progress li.current').count(),1,'exactly one progress step is active');
 assert.equal(await pick('[data-client-choice]').count(),4,'all four client cards are present');
 await page.waitForFunction(()=>{
  const root=document.querySelector('#fixture').shadowRoot;
  const logos=[...root.querySelectorAll('.source-client-logo')];
  return logos.length===4&&logos.every(image=>image.complete&&image.naturalWidth>0);
 },null,{timeout:10000});

 for(const width of [1200,768,540,390]){
  await page.setViewportSize({width,height:860});
  await page.waitForTimeout(60);
  const overflow=await page.evaluate(()=>{
   const main=document.querySelector('#fixture').shadowRoot.querySelector('.ft-main');
   return main.scrollWidth>main.clientWidth+1;
  });
  assert.equal(overflow,false,'Create Ticket must not overflow at '+width+'px');
 }
 await page.setViewportSize({width:1200,height:860});

 // Navigation must work even with every required field empty.
 await pick('#create-next').click();
 assert.equal(await pick('[data-create-stage="1"]:visible').count(),1,'Continue reaches Classification without validation');
 await pick('#create-next').click();
 assert.equal(await pick('[data-create-stage="2"]:visible').count(),1,'Continue reaches Issue Details without validation');
 assert.equal(await pick('#create-submit').isDisabled(),true,'Submit starts disabled when required fields are incomplete');
 await pick('[data-go-stage="0"]').click();
 assert.equal(await pick('[data-create-stage="0"]:visible').count(),1,'progress navigation returns to Client & Location');

 await pick('[data-client-choice="UNIOIL"]').click();
 assert.equal(await pick('select[name=client]').inputValue(),'UNIOIL','client logo card selects the original client field');
 await pick('input[name=stationId]').fill('1013C');
 await pick('input[name=stationName]').fill('UNIOIL AIRPORT ROAD');
 await pick('[data-go-stage="1"]').click();
 await pick('select[name=category]').selectOption('POS Software Issue');
 await pick('select[name=systemType]').selectOption('POS');
 await pick('select[name=priority]').selectOption('Medium');
 await pick('select[name=impactLevel]').selectOption('Informational');
 await pick('[data-go-stage="2"]').click();
 await pick('input[name=title]').fill('Synthetic POS failure ticket');
 await pick('textarea[name=description]').fill('Synthetic report with sufficient details and a reproducible issue.');
 assert.equal(await pick('#create-submit').isDisabled(),true,'reporting channel is still required');
 await pick('select[name=reportingChannel]').selectOption('Email or Message');
 assert.equal(await pick('#create-submit').isDisabled(),false,'Submit enables after all required fields across the three steps are valid');
 const submitColor=await pick('#create-submit').evaluate(button=>getComputedStyle(button).backgroundColor);
 assert.equal(submitColor,'rgb(22, 163, 74)','ready Submit button is green');
 await pick('.source-create-review-shell summary').click();
 assert.match(await pick('#source-create-review').innerText(),/UNIOIL/);
 assert.match(await pick('#source-create-review').innerText(),/Synthetic POS failure ticket/);

 // Critical priority adds two conditional required fields without blocking navigation.
 await pick('[data-go-stage="1"]').click();
 await pick('select[name=priority]').selectOption('Critical');
 await pick('[data-go-stage="2"]').click();
 assert.equal(await pick('#create-submit').isDisabled(),true,'critical escalation fields are required');
 await pick('textarea[name=escalationJustification]').fill('Critical issue affects station sales and requires immediate escalation.');
 await pick('input[name=affectedTransactions]').fill('100');
 assert.equal(await pick('#create-submit').isDisabled(),false,'critical submission enables after its conditional fields are complete');

 assert.deepEqual(pageErrors,[],'no browser runtime errors');
 console.log('CP-FT-UI-10 PASS: three-step navigation, final validation gate, green submit state, supplied logos and responsive layout.');
}finally{
 await browser.close();
}
