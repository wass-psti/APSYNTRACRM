// CP-FT-STATIONS-02 browser acceptance: Station Manager opens (empty, with a notice)
// when the registry migration has not been applied yet, instead of failing.
//   node scripts/cp-ft-stations-02-browser.mjs [screenshot-dir]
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
const setup=`const fixture=${JSON.stringify({workspace,userId})};globalThis.__missing=true;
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
 if(globalThis.__missing){const e=Error('Could not find the function public.'+name+'(p_workspace_id) in the schema cache');e.status=404;e.code='PGRST202';throw e;}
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
assert.equal(await pick('.error-panel').count(),0,'no "Unable to load this view" error');
assert.match(await pick('.sm-unavailable').textContent(),/station registry isn't installed on the server yet.*20261205093000_cp_ft_stations_01_station_manager\.sql/s);
assert.equal(await pick('[data-sm="new"]').count(),0,'adding stations waits for the registry');
assert.match(await pick('.sm-empty-state').textContent(),/Stations can be added once the registry is installed/);
assert.equal(await pick('.ft-toolbar-title').textContent(),'Station Manager');
assert.equal(await pick('.sm-table th').count(),7,'full list layout is shown');
if(shots){await mkdir(shots,{recursive:true});await page.screenshot({path:join(shots,'station-manager-not-installed.png')});}
// Once the migration is applied, Sync loads the real (empty) registry.
await page.evaluate(()=>{globalThis.__missing=false;});
await pick('#refresh').click();
await page.waitForFunction(()=>!document.querySelector('#fixture').shadowRoot.querySelector('.sm-unavailable'));
assert.equal(await pick('[data-sm="new"]').count(),1,'Add Station available after install');
assert.deepEqual(errors,[]);
await browser.close();
console.log('CP-FT-STATIONS-02 browser acceptance: PASS');
