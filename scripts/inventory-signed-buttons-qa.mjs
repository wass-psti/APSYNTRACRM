/** Authenticate real users against an isolated M45 Supabase replay. Never use a hosted project. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from '../frontend/workspace-identity.js';

assert.equal(process.env.GITHUB_ACTIONS,'true','Use a disposable GitHub runner');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
function localUrl(value) {
  const url=new URL(value);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Acceptance must use loopback services');
  return url;
}
const api=localUrl(status.API_URL).origin;
const dbUrl=localUrl(status.DB_URL).toString();
const anon=status.ANON_KEY;
const service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service,'Disposable stack keys are required');
const {Client}=createRequire(resolve(process.env.INVENTORY_TEST_TOOLS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});

const root=resolve('.cloudflare-build/APSYNTRACRM');
const basePath='/APSYNTRACRM';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
let origin,browser;
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,origin).pathname;
    if(!pathname.startsWith(basePath+'/'))return res.writeHead(404).end();
    const path=pathname.slice(basePath.length);
    if(path==='/frontend/config.js'){
      return res.writeHead(200,{'content-type':'text/javascript'}).end(
        'export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';export const APP_NAME="APSYNTRA CRM";');
    }
    if(path==='/'||path==='/index.html'){
      const html=(await readFile(resolve(root,'index.html'),'utf8')).replace(/connect-src ([^;]+);/,(_,sources)=>
        'connect-src '+sources.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'')+' '+api+' '+api.replace(/^http/,'ws')+';');
      return res.writeHead(200,{'content-type':'text/html'}).end(html);
    }
    const file=resolve(root,'.'+path);
    if(!file.startsWith(root+sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{if(!res.headersSent)res.writeHead(404).end();}
});

async function createActor(label,platformRole){
  const email='inventory-'+label+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const response=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true})
  });
  assert.ok(response.ok,'Disposable GoTrue user setup failed');
  const {id}=await response.json();
  assert.ok(id);
  await db.query(`insert into public.profiles(id,email,display_name,platform_role,status)
     values($1,$2,$3,$4,'active') on conflict(id) do update
     set display_name=excluded.display_name,platform_role=excluded.platform_role,status='active'`,[id,email,'Inventory '+label,platformRole]);
  await db.query(`insert into public.workspace_members(workspace_id,user_id,active)
    values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true`,[workspaceId,id]);
  return {id,email,password,label};
}
async function seedItems(actor){
  const category=randomUUID(),unit=randomUUID();
  await db.query('insert into inventory.categories(id,workspace_id,name,depth,created_by,updated_by) values($1,$2,$3,1,$4,$4)',
    [category,workspaceId,'Inventory layout QA '+category,actor.id]);
  await db.query('insert into inventory.units(id,workspace_id,name,created_by,updated_by) values($1,$2,$3,$4,$4)',
    [unit,workspaceId,'Inventory layout QA '+unit,actor.id]);
  const seeded={};
  for(const company of ['WASS','PSTI']){
    const id=randomUUID(),sku='QA-'+company+'-'+id;
    await db.query(`insert into inventory.items(id,workspace_id,company_code,sku,name,category_id,unit_id,created_by,updated_by)
      values($1,$2,$3,$4,$5,$6,$7,$8,$8)`,[id,workspaceId,company,sku,'Disposable '+company+' layout item',category,unit,actor.id]);
    seeded[company]={id,sku};
  }
  return seeded;
}
async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  await page.goto(origin+basePath+'/#/login');
  await page.locator('#login-form input[type=email]').fill(user.email);
  await page.locator('#login-form input[type=password]').fill(user.password);
  const [response]=await Promise.all([
    page.waitForResponse(res=>new URL(res.url()).pathname==='/auth/v1/token'),
    page.locator('#login-form button[type=submit]').click(),
  ]);
  assert.equal(response.status(),200,'Real GoTrue sign-in failed');
  const session=await response.json();
  assert.equal(session.user.id,user.id);
  const headers={apikey:anon,authorization:'Bearer '+session.access_token};
  const verified=await context.request.get(api+'/auth/v1/user',{headers});
  assert.equal(verified.status(),200);
  assert.equal((await verified.json()).id,user.id);
  await page.getByText('Secure session',{exact:true}).waitFor();
  const signed={context,page,headers};
  const before=await rpc(signed,'wm_auth_access_context',{});
  assert.equal(before.user_id,user.id,'Unexpected signed workspace actor');
  assert.ok(before.workspace_id,'Fixture is not in an active workspace');
  // New verified accounts may initially open their provisioned Main workspace.
  // Reuse the real signed workspace selector instead of overriding access.
  if(before.workspace_id!==workspaceId){
    await rpc(signed,'wm_ws01_select',{
      p_workspace_id:workspaceId,p_expected_workspace_id:before.workspace_id,
    });
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByText('Secure session',{exact:true}).waitFor();
  }
  const current=await rpc(signed,'wm_auth_access_context',{});
  assert.equal(current.workspace_id,workspaceId,'Test account must be signed into Work Management');
  assert.equal(current.user_id,user.id);
  assert.equal(current.auxiliary_application_access?.inventory!==false,!user.denied);
  return signed;
}

async function rpc(session, name, data, expected=200) {
  const reply=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data});
  const result=await reply.json();
  const diagnosis=reply.status()===expected?'':(' ('+String(result?.code||'')+' '+String(result?.message||'').slice(0,220)+')');
  assert.equal(reply.status(),expected,name+' returned '+reply.status()+diagnosis);
  return result;
}


async function verifyPeers(group,names){
  const rows=[];
  for(const name of names){
    const button=group.getByRole('button',{name,exact:true}).first();
    await button.waitFor();
    rows.push(await button.evaluate(element=>{
      const box=element.getBoundingClientRect(),style=getComputedStyle(element);
      return {height:Math.round(box.height),padding:style.padding,font:style.fontSize};
    }));
  }
  assert.deepEqual(rows,rows.map(()=>rows[0]),'Comparable controls mismatch: '+names.join(', '));
  return {names,geometry:rows[0]};
}
try{
  await db.connect();
  assert.equal((await db.query("select to_regprocedure('public.inventory_snapshot_v1(uuid,text,uuid,integer,boolean)') is not null as installed")).rows[0].installed,true);
  const admin=await createActor('admin','admin_general_manager');
  const member=await createActor('member','employee');
  // The existing 03B access CI certifies the disabled-entry contract independently.
  // Exercise its genuine signed route here only on a replay that includes that exact migration.
  const hasAuxiliaryGate=(await db.query("select to_regprocedure('private.apsyntra_auxiliary_require_access(uuid,uuid,text)') is not null as installed")).rows[0].installed;
  let denied=null;
  if(hasAuxiliaryGate){
    denied=await createActor('denied','employee');
    denied.denied=true;
    await db.query(`insert into public.apsyntra_workspace_module_roles
      (workspace_id,user_id,module_id,role,enabled,assigned_by,updated_at)
      values($1,$2,'inventory','access-only',false,$3,now())`,[workspaceId,denied.id,admin.id]);
  }
  const seeded=await seedItems(admin);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
  for(const actor of [admin,member]){
    const signed=await signIn(actor);
    for(const company of ['WASS','PSTI']){
      const result=await rpc(signed,'inventory_snapshot_v1',{p_workspace_id:workspaceId,p_company_code:company});
      assert.equal(result.actorId,actor.id);
      assert.equal(result.workspaceId,workspaceId);
      assert.ok(result.items.some(item=>item.id===seeded[company].id));
      assert.ok(result.items.every(item=>item.company_code===company));
    }
    await rpc(signed,'inventory_snapshot_v1',{p_workspace_id:randomUUID(),p_company_code:'WASS'},403);
    const {page}=signed;
    await page.goto(origin+basePath+'/#/inventory/items',{waitUntil:'domcontentloaded'});
    const host=page.locator('#inventory-native-host');
    await host.getByRole('button',{name:'New item',exact:true}).waitFor();
    for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
      await page.setViewportSize({width,height:900});
      await page.evaluate(value=>document.documentElement.setAttribute('data-aps-monday-theme',value),theme);
      await host.locator('.inventory-root[data-theme="'+theme+'"]').waitFor();
      for(const company of ['WASS','PSTI']){
        await host.getByRole('combobox',{name:'Company',exact:true}).selectOption(company);
        // Inventory renders both the responsive card and desktop table. Require
        // the correct visible record, not the first hidden desktop duplicate.
        await host.getByText(seeded[company].sku,{exact:true}).filter({visible:true}).first().waitFor();
        const toolbar=await verifyPeers(host,['Scan barcode / QR','Export loaded CSV','New item']);
        await host.getByRole('button',{name:'New item',exact:true}).click();
        const dialog=host.getByRole('dialog',{name:'New item',exact:true});
        const utilities=await verifyPeers(dialog,['Use SKU as barcode','Generate QR payload']);
        const actions=await verifyPeers(dialog,['Close','Save item']);
        await dialog.getByRole('button',{name:'Close',exact:true}).click();
        console.log('INVENTORY_SIGNED_BUTTONS '+JSON.stringify({actor:actor.label,company,width,theme,toolbar,utilities,actions}));
      }
    }
    await signed.context.close();
  }
  if(denied){
  const blocked=await signIn(denied);
  await rpc(blocked,'inventory_snapshot_v1',{p_workspace_id:workspaceId,p_company_code:'WASS'},403);
  let inventoryReads=0;
  blocked.page.on('request',request=>{
    if(new URL(request.url()).pathname.includes('/rpc/inventory_'))inventoryReads++;
  });
  await blocked.page.goto(origin+basePath+'/#/inventory/items',{waitUntil:'domcontentloaded'});
  await blocked.page.getByText('Application access is disabled.',{exact:true}).waitFor();
  assert.equal(await blocked.page.locator('#inventory-native-host').count(),0);
  assert.equal(inventoryReads,0);
  console.log('INVENTORY_SIGNED_BUTTONS_DENIED PASS: denied snapshot and route; zero native Inventory requests');
  await blocked.context.close();
  }else{
    console.log('INVENTORY_AUXILIARY_DISABLED_SIGNED_NOT_COVERED: frozen replay plus registered Inventory sequence predates December 11; separate existing 03B contract workflow remains required.');
  }
}finally{
  await browser?.close();
  if(server.listening) await new Promise(resolve=>server.close(resolve));
  await db.end().catch(()=>{});
}
