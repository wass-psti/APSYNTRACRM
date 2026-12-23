// CP-FT-STATIONS-01 browser acceptance: Station Manager list/detail/edit flows,
// logos, page title, and navigation without the full-screen splash.
// Uses an in-memory stand-in for the fueltrans_station_*_v1 functions.
//   node scripts/cp-ft-stations-01-browser.mjs [screenshot-dir]
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {chromium} from 'playwright';

const root=process.cwd();
const shots=process.argv[2]||'';
const workspace='11111111-1111-4111-8111-111111111111';
const userId='22222222-2222-4222-8222-222222222222';
const source=await readFile(join(root,'frontend/fueltrans/app.js'),'utf8');
const importNames=[...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/supabase-client\.js'/g)]
 .flatMap(match=>match[1].split(',').map(x=>x.trim()));
const setup=`const fixture=${JSON.stringify({workspace,userId})};
const member={workspace_id:fixture.workspace,user_id:fixture.userId,role:"admin",client_code:null,enabled:true,status:"active",display_name:"QA Engineer",email:"qa@example.test"};
const db={stations:[],docs:[],secrets:new Map(),variables:null,variablesRevision:0,calls:[]};
globalThis.__stationDb=db;
const uuid=()=>crypto.randomUUID();
const json=s=>({id:s.id,workspaceId:fixture.workspace,network:s.network,siteId:s.siteId,name:s.name,anydeskPos:s.anydeskPos||null,anydeskBos:s.anydeskBos||null,
 hasPassword:db.secrets.has(s.id),deployment:s.deployment,hasPtu:s.hasPtu,revision:s.revision,updatedAt:new Date().toISOString(),
 documents:db.docs.filter(d=>d.stationId===s.id).map(d=>({id:d.id,kind:d.kind,name:d.name,mime:d.mime||null,sizeBytes:d.sizeBytes||null,isLink:Boolean(d.link),createdAt:d.createdAt}))});
const fail=m=>{throw Error(m);};
async function station(name,p){
 db.calls.push(name);await new Promise(r=>setTimeout(r,40));
 if(p.p_workspace_id!==fixture.workspace)fail('wrong workspace');
 if(name==='fueltrans_station_list_v1')return {contract:'fueltrans-stations-v1',workspaceId:fixture.workspace,role:'admin',canEdit:true,canRevealSecrets:true,variables:db.variables,variablesRevision:db.variablesRevision,stations:db.stations.map(json)};
 if(name==='fueltrans_station_secret_v1')return {stationId:p.p_station_id,password:db.secrets.get(p.p_station_id)??null};
 if(name==='fueltrans_station_save_v1'){
  const x=p.p_station;
  if(!x.id){if(db.stations.some(s=>s.siteId.toUpperCase()===x.siteId.toUpperCase()))fail('duplicate key value violates unique constraint "fueltrans_stations_site_uq"');
   const s={id:uuid(),network:x.network,siteId:x.siteId,name:x.name,anydeskPos:x.anydeskPos||'',anydeskBos:x.anydeskBos||'',deployment:x.deployment||{},hasPtu:false,revision:1};
   if(x.anydeskPassword)db.secrets.set(s.id,x.anydeskPassword);db.stations.push(s);return json(s);}
  const s=db.stations.find(v=>v.id===x.id);if(!s||s.revision!==p.p_expected_revision)fail('Station changed or was removed. Refresh and try again.');
  for(const k of ['network','siteId','name','anydeskPos','anydeskBos','deployment','hasPtu'])if(k in x)s[k]=x[k];
  if('anydeskPassword' in x){if(x.anydeskPassword)db.secrets.set(s.id,x.anydeskPassword);else db.secrets.delete(s.id);}
  s.revision++;return json(s);
 }
 if(name==='fueltrans_station_delete_v1'){db.stations=db.stations.filter(s=>s.id!==p.p_station_id);db.docs=db.docs.filter(d=>d.stationId!==p.p_station_id);return {stationId:p.p_station_id,removed:true};}
 if(name==='fueltrans_station_document_add_v1'){const d={id:uuid(),stationId:p.p_station_id,...p.p_document,createdAt:new Date().toISOString()};db.docs.push(d);return {id:d.id};}
 if(name==='fueltrans_station_document_get_v1'){const d=db.docs.find(v=>v.id===p.p_document_id);return {id:d.id,name:d.name,mime:d.mime||null,contentBase64:d.contentBase64||null,link:d.link||null};}
 if(name==='fueltrans_station_document_delete_v1'){db.docs=db.docs.filter(d=>d.id!==p.p_document_id);return {id:p.p_document_id,removed:true};}
 if(name==='fueltrans_station_variables_save_v1'){if(p.p_expected_revision!==db.variablesRevision)fail('Deployment variables changed.');db.variables=p.p_variables;db.variablesRevision++;return {variables:db.variables,revision:db.variablesRevision};}
 fail('unexpected '+name);
}`;
const implementations={
 verifiedUser:'async()=>({id:fixture.userId,email:"qa@example.test"})',
 select:'async table=>table==="fueltrans_memberships"?[member]:[]',
 countTickets:'async()=>0',
 listTickets:'async()=>({rows:[],totalRange:"*/0"})',
 readCollection:'async()=>[]',
 readBugDraftState:'async()=>({revision:0,value:{items:[]}})',
 readSharedIssues:'async()=>[]',
 readTicketDraftState:'async()=>null',
 readFreshFuelTransMembership:'async()=>member',
 callStationRpc:'station'
};
const mockClient=setup+'\n'+[...new Set(importNames)].map(name=>
 'export const '+name+'='+(implementations[name]||'async()=>{throw Error("Fixture call disabled: '+name+'")}')+';').join('\n');
const mockStorage='export const listEvidence=async()=>[];export const signedEvidenceUrl=async()=>"";export const uploadEvidence=async()=>{throw Error("Fixture upload disabled")};';
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#edf1f8"><section id="fixture"></section><script type="module" src="/fixture-boot.js"></script></body></html>';
const boot=`import {mountFuelTrans} from '/frontend/fueltrans/app.js';
const host=document.querySelector('#fixture');
const shadow=host.attachShadow({mode:'open'});
for(const filename of ['styles.css','reference-design.css','operational-design02.css','station-design03.css','station-reconcile04.css','queue-reference26.css']){
 const link=document.createElement('link');link.rel='stylesheet';link.href='/frontend/fueltrans/'+filename;shadow.append(link);
}
const root=document.createElement('div');root.className='ft-root';shadow.append(root);
location.hash='#/boards/fixture/fueltrans/station-history';
mountFuelTrans(root,{workspaceId:'${workspace}',route:'station-history',base:'#/boards/fixture/fueltrans'});`;
const types={'.css':'text/css','.js':'application/javascript','.webp':'image/webp','.png':'image/png'};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,chromiumSandbox:false});
const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
await page.route('http://localhost/**',async route=>{
 const url=new URL(route.request().url());
 let body,contentType;
 if(url.pathname==='/fixture'){body=html;contentType='text/html';}
 else if(url.pathname==='/fixture-boot.js'){body=boot;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/supabase-client.js'){body=mockClient;contentType='application/javascript';}
 else if(url.pathname==='/frontend/fueltrans/storage-client.js'){body=mockStorage;contentType='application/javascript';}
 else if(url.pathname.startsWith('/frontend/')){const file=join(root,url.pathname.slice(1));body=await readFile(file);contentType=types[extname(file)]||'application/octet-stream';}
 else throw Error('Unexpected fixture request: '+url.pathname);
 await route.fulfill({status:200,body,contentType});
});
if(shots)await mkdir(shots,{recursive:true});
const shot=async name=>{if(shots)await page.screenshot({path:join(shots,name+'.png'),fullPage:false});};
const pick=selector=>page.locator('#fixture '+selector);
const calls=()=>page.evaluate(()=>globalThis.__stationDb?.calls.length??0);

await page.goto('http://localhost/fixture');
await pick('.sm-hero').waitFor({timeout:10000});
// Branding and page title.
assert.equal(await pick('.ft-navigation a.active .ft-nav-text').textContent(),'Station Manager');
assert.equal(await pick('.ft-toolbar-title').textContent(),'Station Manager');
assert.match(await pick('.ft-brand-logo').getAttribute('src'),/assets\/brand\/fueltrans-logo\.webp$/);
assert.match(await pick('.ft-toolbar-logo').getAttribute('src'),/assets\/brand\/watchdog-automation-logo\.webp$/);
assert.ok(await pick('.ft-brand-logo').evaluate(img=>img.complete&&img.naturalWidth>0),'Fueltrans logo loads');
assert.ok(await pick('.ft-toolbar-logo').evaluate(img=>img.complete&&img.naturalWidth>0),'Watchdog logo loads');
assert.equal(await pick('.ft-brand strong').textContent(),'Fueltrans Support');
// Empty registry: nothing seeded.
assert.equal(await pick('.sm-row').count(),0);
assert.match(await pick('.sm-empty-state').textContent(),/No stations recorded yet/);
assert.equal(await pick('.sm-hero-stats dd').first().textContent(),'0');
assert.match(await pick('.sm-badge').first().textContent(),/L1 \/ L2 \/ CALL CENTER & ADMIN CONFIDENTIAL/);
await shot('01-station-manager-empty');

// Add a station; validation first.
await pick('[data-sm="new"]').click();
await pick('form[data-sm-form="new"] button[type="submit"]').click();
assert.match(await pick('.sm-error').textContent(),/Station ID is required/);
await pick('#sm-new-site').fill('1010B');
await pick('#sm-new-network').selectOption('UNIOIL');
await pick('#sm-new-name').fill('FB HARRISON');
await pick('#sm-new-pos').fill('174 742 6055');
await pick('#sm-new-bos').fill('129 010 9200');
await pick('#sm-new-password').fill('Pa55word!');
await shot('02-add-station');
await pick('form[data-sm-form="new"] button[type="submit"]').click();
await pick('.sm-header h1').waitFor();
assert.equal(await pick('.sm-header h1').textContent(),'UNIOIL FB HARRISON');
assert.match(await pick('.sm-sub').textContent(),/UNIOIL.*SITE.*1010B/s);
assert.match(await pick('.sm-header-actions').textContent(),/No permit.*0\/51 recorded.*Smart Scan.*Edit Station/s);
assert.equal(await pick('.sm-tab.is-active').textContent(),'AnyDesk Access');
assert.match(await pick('.sm-access').textContent(),/174 742 6055.*129 010 9200/s);
assert.equal(await pick('.sm-access a[href^="anydesk:"]').first().getAttribute('href'),'anydesk:1747426055');
assert.ok(!(await pick('.sm-page').textContent()).includes('Pa55word!'),'password hidden until revealed');
await shot('03-detail-anydesk');

// Reveal is an explicit, per-station request.
const before=await calls();
await pick('[data-sm="reveal"]').click();
await page.waitForFunction(()=>document.querySelector('#fixture').shadowRoot.querySelector('.sm-secret.is-shown'));
assert.equal(await pick('.sm-secret').textContent(),'Pa55word!');
assert.equal(await page.evaluate(()=>globalThis.__stationDb.calls.at(-1)),'fueltrans_station_secret_v1');
assert.equal(await calls(),before+1);
await pick('[data-sm="reveal"]').click();
assert.equal(await pick('.sm-secret').textContent(),'•••••••••');

// Edit Station header.
await pick('[data-sm="edit"][data-part="header"]').click();
assert.equal(await pick('#sm-edit-site').inputValue(),'1010B');
await shot('04-edit-station');
await pick('#sm-edit-name').fill('FB HARRISON QC');
await pick('form[data-sm-form="header"] button[type="submit"]').click();
await page.waitForFunction(()=>document.querySelector('#fixture').shadowRoot.querySelector('.sm-header h1')?.textContent==='UNIOIL FB HARRISON QC');

// AnyDesk edit mode exposes Remove station.
await pick('[data-sm="edit"][data-part="anydesk"]').click();
assert.equal(await pick('#sm-ad-pos').inputValue(),'174 742 6055');
assert.equal(await pick('#sm-ad-password').inputValue(),'','stored password is never prefilled');
assert.equal(await pick('[data-sm="remove-station"]').textContent(),'Remove station');
await shot('05-anydesk-edit');
await pick('[data-sm="cancel"]').click();

// Deployment tracker: 8 categories, 51 details; values survive category switches.
const tabBefore=await calls();
await pick('[data-sm="tab"][data-tab="deployment"]').click();
assert.equal(await calls(),tabBefore,'tabs redraw from memory');
assert.equal(await pick('.sm-cat').count(),8);
assert.match(await pick('.sm-card-head p').textContent(),/0 of 51 details recorded/);
assert.deepEqual(await pick('.sm-cat small').allTextContents(),['0/7','0/3','0/10','0/3','0/5','0/7','0/6','0/10']);
await shot('06-deployment-tracker');
await pick('[data-sm="edit"][data-part="deployment"]').click();
await pick('#sm-dep-no_of_slaves').fill('2');
await pick('#sm-dep-fcc').fill('Orpak');
await pick('[data-sm="category"][data-key="pos_receipt_business"]').click();
await pick('#sm-dep-business_name').fill('Harrison Fuels Inc.');
await shot('07-deployment-edit');
await pick('[data-sm="category"][data-key="core_hardware"]').click();
assert.equal(await pick('#sm-dep-no_of_slaves').inputValue(),'2','typed values kept across categories');
await pick('form[data-sm-form="deployment"] button[type="submit"]').click();
await page.waitForFunction(()=>/3 of 51 details recorded/.test(document.querySelector('#fixture').shadowRoot.querySelector('.sm-card-head p')?.textContent||''));
assert.match(await pick('.sm-header-actions').textContent(),/3\/51 recorded/);

// Permit to Use.
await pick('[data-sm="tab"][data-tab="permit"]').click();
assert.match(await pick('.sm-permit').textContent(),/No permit recorded.*Permit documents \(0\)/s);
await pick('[data-sm="edit"][data-part="permit"]').click();
assert.match(await pick('.sm-permit').textContent(),/Station has a Permit to Use \(PTU\).*Upload permit \(PDF or image\).*PDFs up to 1\.5 MB or images\. Larger files: paste a link\./s);
await pick('#sm-link-permit').fill('javascript:alert(1)');
await pick('[data-sm="doc-link"][data-kind="permit"]').click();
assert.match(await pick('.sm-error').textContent(),/https/);
await pick('#sm-link-permit').fill('https://files.example.test/permits/PTU-1010B.pdf');
await pick('[data-sm="doc-link"][data-kind="permit"]').click();
await page.waitForFunction(()=>/Permit documents \(1\)/.test(document.querySelector('#fixture').shadowRoot.querySelector('.sm-permit')?.textContent||''));
await pick('[data-sm-upload="permit"]').setInputFiles({name:'ptu-scan.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test')});
await page.waitForFunction(()=>/Permit documents \(2\)/.test(document.querySelector('#fixture').shadowRoot.querySelector('.sm-permit')?.textContent||''));
await pick('#sm-has-ptu').check();
await shot('08-permit-edit');
await pick('form[data-sm-form="permit"] button[type="submit"]').click();
await page.waitForFunction(()=>/Permit on file/.test(document.querySelector('#fixture').shadowRoot.querySelector('.sm-header-actions')?.textContent||''));

// Deployment variables: add a detail, total becomes 52.
await pick('[data-sm="tab"][data-tab="deployment"]').click();
await pick('[data-sm="variables"]').click();
await pick('[data-sm="var-add"][data-cat="1"]').click();
await pick('#sm-var-1-3').fill('Opening Date');
await shot('09-variables');
await pick('form[data-sm-form="variables"] button[type="submit"]').click();
await page.waitForFunction(()=>/of 52 details recorded/.test(document.querySelector('#fixture').shadowRoot.querySelector('.sm-card-head p')?.textContent||''));
const saved=await page.evaluate(()=>globalThis.__stationDb.variables[1].fields.at(-1));
assert.deepEqual(saved,{key:'opening_date',label:'Opening Date',wide:false});

// Back to the list: one row, search and network chips filter in place.
await pick('[data-sm="list"]').click();
await pick('.sm-row').first().waitFor();
assert.equal(await pick('.sm-row').count(),1);
assert.match(await pick('.sm-row').textContent(),/1010B.*UNIOIL FB HARRISON QC.*174 742 6055.*129 010 9200.*3\/52 recorded/s);
await pick('#sm-search').pressSequentially('zzz');
assert.equal(await pick('.sm-row').count(),0);
assert.equal(await pick('#sm-search').evaluate(el=>el===el.getRootNode().activeElement),true,'search keeps focus while filtering');
await pick('#sm-search').fill('');await pick('#sm-search').pressSequentially('1747');
assert.equal(await pick('.sm-row').count(),1,'AnyDesk number search');
await pick('#sm-search').fill('');await pick('#sm-search').dispatchEvent('input');
await pick('[data-sm="network"][data-network="PETRON"]').click();
assert.equal(await pick('.sm-row').count(),0);
await pick('[data-sm="network"][data-network="all"]').click();
await shot('10-station-list');

// Keyboard open, then remove the station.
await pick('.sm-row').first().focus();await page.keyboard.press('Enter');
await pick('.sm-header h1').waitFor();
await pick('[data-sm="edit"][data-part="anydesk"]').click();
await pick('[data-sm="remove-station"]').click();
await pick('.sm-empty-state').waitFor();
assert.equal(await page.evaluate(()=>globalThis.__stationDb.stations.length),0);
assert.equal(await page.evaluate(()=>globalThis.__stationDb.docs.length),0);

// Navigation keeps the shell: no full-screen splash between menus.
await pick('.ft-navigation a[href$="/dashboard"]').click();
await page.waitForFunction(()=>document.querySelector('#fixture').shadowRoot.querySelector('.ft-toolbar-title')?.textContent==='Dashboard');
const sawSplash=await page.evaluate(async()=>{
 const shadow=document.querySelector('#fixture').shadowRoot;let splash=false;
 const watch=new MutationObserver(()=>{if(!shadow.querySelector('.ft-application'))splash=true;});
 watch.observe(shadow,{childList:true,subtree:true});
 shadow.querySelector('.ft-navigation a[href$="/station-history"]').click();
 await new Promise(r=>setTimeout(r,400));watch.disconnect();return splash;
});
assert.equal(sawSplash,false,'menu navigation never replaces the portal shell');
assert.equal(await pick('.ft-toolbar-title').textContent(),'Station Manager');
assert.deepEqual(errors,[],'no page errors');

// Narrow layout stays usable.
await page.setViewportSize({width:760,height:900});
await pick('[data-sm="new"]').click();
await shot('11-mobile-add');
await browser.close();
console.log('CP-FT-STATIONS-01 browser acceptance: PASS');
