// V13F: actual source application, real local Auth and PostgREST. No production writes.
import assert from 'node:assert/strict';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const digest=x=>createHash('sha256').update(x).digest('hex');
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const versions={'reamkit':'1.37.1','cross-spawn':'7.1.1','minimatch':'11.0.10','fast-xml-parser':'5.12.1'};
// PostgreSQL update IDs are bigint identity values, not UUIDs. SQL must serialize
// them as decimal strings before JSON.parse, including above MAX_SAFE_INTEGER.
export function assertUpdateIdentity(id){
 assert.equal(typeof id,'string','Update ID must be serialized as decimal text by PostgreSQL');
 assert.match(id,/^[1-9][0-9]{0,18}$/,'Expected positive bigint update ID');
 assert.ok(BigInt(id)<=9223372036854775807n,'Update ID exceeds PostgreSQL bigint range');
 return id;
}
export function verifyUpdateIdentityContract(){
 for(const id of ['5','9007199254740993','9223372036854775807'])assert.equal(assertUpdateIdentity(JSON.parse(JSON.stringify({id})).id),id);
 for(const id of [5,null,'0','-1','05','1.5','9223372036854775808','00000000-0000-4000-8000-000000000001'])assert.throws(()=>assertUpdateIdentity(id));
}


export function validateReadbackShell(shell,board,requiredGroup,expectedGroups=null){
 assert.equal(shell?.board?.id,board,'Signed shell returned wrong board');
 assert.ok(Array.isArray(shell.groups),'Signed shell groups missing');
 const ids=shell.groups.map(x=>x.id);for(const id of ids)assert.match(id,uuid);
 assert.equal(new Set(ids).size,ids.length,'Duplicate group identities in signed shell');
 assert.ok(ids.includes(requiredGroup),'Expected group absent from signed shell');
 if(expectedGroups!==null)assert.deepEqual([...ids].sort(),[...expectedGroups].sort(),'Fresh signed shell group IDs differ');
 return ids;
}
export function verifyReadbackContract(){
 const [b,g,c]=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];
 const shell={board:{id:b},groups:[{id:g},{id:c}]};
 assert.deepEqual(validateReadbackShell(shell,b,g,[c,g]),[g,c]);
 assert.deepEqual(validateReadbackShell(shell,b,g),[g,c]);
 assert.throws(()=>validateReadbackShell(shell,c,g));
 assert.throws(()=>validateReadbackShell(shell,b,b));
 assert.throws(()=>validateReadbackShell(shell,b,g,[g]));
 assert.throws(()=>validateReadbackShell({board:{id:b},groups:[{id:g},{id:g}]},b,g));
 assert.throws(()=>validateReadbackShell({board:{id:b},groups:[{id:5}]},b,g));
 assert.throws(()=>validateReadbackShell({board:{id:b}},b,g));
}

const originalPolicy = "default-src 'self'; script-src 'self' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; style-src-attr 'none'; img-src 'self' data: blob: https://tile.openstreetmap.org https://jtlusodorfnyzgyuewkz.supabase.co; font-src 'self'; media-src 'self' blob:; connect-src 'self' https://jtlusodorfnyzgyuewkz.supabase.co wss://jtlusodorfnyzgyuewkz.supabase.co https://unpkg.com; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://formsubmit.co; frame-src blob:;";
export function localizeR142Policy(html,api='http://127.0.0.1:54321'){
 assert.equal(api,'http://127.0.0.1:54321','Only disposable gateway permitted');
 const metas=[...html.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/?>/g)];
 assert.equal(metas.length,1,'Expected exactly one HTML CSP');
 assert.equal(metas[0][1],originalPolicy,'Original HTML CSP changed');
 const local=originalPolicy.replaceAll('https://jtlusodorfnyzgyuewkz.supabase.co',api).replaceAll('wss://jtlusodorfnyzgyuewkz.supabase.co','ws://127.0.0.1:54321');
 assert.ok(local.includes("connect-src 'self' "+api+' ws://127.0.0.1:54321 '));
 return html.replace(metas[0][0],metas[0][0].replace(originalPolicy,local));
}

// Only known denial reasons are recorded; unknown bodies are not serialized.
export function classifyDenial(name,body){
 const code=typeof body?.code==='string'&&/^[A-Z0-9]{5,12}$/.test(body.code)?body.code:null;
 const reason=code==='42501'?({
  'Authentication required':'authentication-required',
  'Active profile required':'active-profile-required',
  'Active workspace membership required':'workspace-membership-required',
  'Native application assignment is not active':'native-assignment-denied',
  'Native application role is unavailable':'native-role-unavailable'
 }[body.message]||'other-42501'):'unclassified';
 return {code,reason};
}
export function verifyDenialContract(){
 assert.deepEqual(classifyDenial('native_application_board_context',{code:'42501',message:'Native application assignment is not active'}),{code:'42501',reason:'native-assignment-denied'});
 assert.deepEqual(classifyDenial('apsyntra_app_order_read',{code:'42501',message:'Active workspace membership required'}),{code:'42501',reason:'workspace-membership-required'});
 assert.deepEqual(classifyDenial('x',{code:'secret token',message:'private data'}),{code:null,reason:'unclassified'});
 assert.deepEqual(classifyDenial('x',{code:'42501',message:'private data'}),{code:'42501',reason:'other-42501'});
}

// Read-only DOM instrumentation. No event dispatch, style injection, or forced input.
// Only synthetic board geometry and bounded CSS metadata are retained.
export function captureGroupMenuGeometry(heading,{key,includeRules=false}){
 const label=el=>el?{tag:el.tagName.toLowerCase(),classes:[...el.classList].slice(0,12).map(x=>x.slice(0,80))}:null;
 const rect=r=>({x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,right:r.right,bottom:r.bottom,left:r.left});
 const viewport={width:innerWidth,height:innerHeight,client_width:document.documentElement.clientWidth,client_height:document.documentElement.clientHeight,scroll_x:scrollX,scroll_y:scrollY,device_pixel_ratio:devicePixelRatio};
 const props=['display','visibility','position','pointerEvents','opacity','overflowX','overflowY','top','right','bottom','left','transform','zIndex','maxHeight','contain','clipPath'];
 const style=el=>{const cs=getComputedStyle(el);return Object.fromEntries(props.map(k=>[k,cs[k]]));};
 const info=el=>{
  if(!el)return null;
  const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  const inViewport=x>=0&&x<viewport.client_width&&y>=0&&y<viewport.client_height;
  const top=inViewport?document.elementFromPoint(x,y):null;
  return {...label(el),rect:rect(r),style:style(el),hovered:el.matches(':hover'),center_in_viewport:inViewport,center_hits_element:!!top&&el.contains(top),top_element:label(top),scroll:{left:el.scrollLeft,top:el.scrollTop,width:el.scrollWidth,height:el.scrollHeight,client_width:el.clientWidth,client_height:el.clientHeight}};
 };
 const menu=heading.querySelector('details.mb123-group-menu');
 const summary=menu?.querySelector('summary');
 const popover=menu?.querySelector('.mb123-group-options');
 const trigger=menu?.querySelector('[data-mb126-sub="'+key+'"]');
 const panel=menu?.querySelector('[data-mb126-panel="'+key+'"]');
 const parents=[];for(let el=trigger??menu??heading;el&&parents.length<20;el=el.parentElement)parents.push(info(el));
 const result={viewport,heading:info(heading),menu:info(menu),menu_open:menu?.open??null,parent_popover:info(popover),parent_top_layer:popover?.matches(':popover-open')??false,panel_top_layer:panel?.matches(':popover-open')??false,summary:info(summary),trigger:info(trigger),trigger_expanded:trigger?.getAttribute('aria-expanded')??null,panel:info(panel),ancestors:parents,dependency_globals:{floating_ui_core:typeof globalThis.FloatingUICore,floating_ui_dom:typeof globalThis.FloatingUIDOM}};
 if(includeRules){
  const rules=[],targets=[heading,menu,summary,popover,trigger,panel].filter(Boolean);let inaccessible=0;
  const visit=(list,sheet)=>{for(const rule of list){if(rules.length>=80)return;try{
   if(rule.constructor.name==='CSSMediaRule'&&!matchMedia(rule.conditionText).matches)continue;
   if(rule.constructor.name==='CSSSupportsRule'&&!CSS.supports(rule.conditionText))continue;
   if(rule.selectorText&&/mb123|mb126|group-heading|aps-action-menu-|aps-foreground/.test(rule.selectorText)&&targets.some(el=>{try{return el.matches(rule.selectorText);}catch{return false;}})){
    const declarations={};for(const k of ['display','visibility','position','pointer-events','opacity','overflow','overflow-x','overflow-y','top','right','bottom','left','transform','z-index','max-height','contain','clip-path']){const value=rule.style.getPropertyValue(k);if(value)declarations[k]=value+(rule.style.getPropertyPriority(k)?' !important':'');}
    if(Object.keys(declarations).length)rules.push({sheet,selector:rule.selectorText.slice(0,300),declarations});
   }
   if(rule.cssRules?.length)visit(rule.cssRules,sheet);
  }catch{}}};
  for(const [i,sheet] of [...document.styleSheets].entries()){try{visit(sheet.cssRules,i);}catch{inaccessible++;}}
  result.matching_geometry_rules=rules;result.inaccessible_stylesheets=inaccessible;
 }
 return result;
}

// Handle only the exact native confirmation for this synthetic group. Never
// globally accept dialogs or bypass the application's actual confirmation.
export async function acceptR143RestoreConfirmation(page,title,click){
 const expected=`Restore ${title} to its active location?`;
 let handling;
 const handler=dialog=>{
  handling=(async()=>{
   if(dialog.type()!=='confirm'||dialog.message()!==expected){
    await dialog.dismiss();return {ok:false,reason:'Unexpected restore confirmation'};
   }
   await dialog.accept();return {ok:true};
  })().catch(()=>({ok:false,reason:'Restore confirmation handling failed'}));
 };
 page.once('dialog',handler);
 try{
  await click();
  assert.ok(handling,'Expected native restore confirmation did not appear');
  const result=await handling;assert.ok(result.ok,result.reason);
  return true;
 }finally{page.off('dialog',handler);}
}

// Compare the existing native DELETE behavior against the added restrictive guard.
// Never interpret an HTTP 2xx alone as a successful deletion.
export async function compareNativeOrphanCleanup({withoutGuard,restoreGuard,attempt,ensureObject,verifyPolicies}){
 let baseline;
 await withoutGuard();
 try { baseline=await attempt('baseline'); }
 finally { await restoreGuard(); }
 await verifyPolicies();
 await ensureObject();
 const guarded=await attempt('guarded');
 assert.equal(guarded.remaining,baseline.remaining,'D1 changed native orphan cleanup outcome');
 assert.equal(guarded.status,baseline.status,'D1 changed native orphan cleanup HTTP status');
 assert.ok([0,1].includes(guarded.remaining),'Unexpected orphan object count');
 await ensureObject();
 return {baseline,guarded,parity_verified:true,policies_restored:true};
}

export async function runR142SignedBrowser({root,workdir,container}){
 assert.equal(container,'supabase_db_cp-tt-crm-02a8-replay');
 assert.equal(process.env.DOCKER_HOST,undefined);assert.equal(process.env.DOCKER_CONTEXT,undefined);
 const output=join(root,'artifacts','r143d1b-signed-browser-result.json');
 const evidence={revision:'R143D1B',restore_confirmations:[],recovery_steps:[],status:'RUNNING',full_application_source:true,compiled_local_distribution_verified:false,production_bundle_tested:false,production_credentials_used:false,production_deployment_authorized:false,full_database_parity_verified:false,full_release_acceptance_verified:false,checks:[],rpc_responses:[],blocked_external_requests:0,blocked_external_websockets:0,ledger_unchanged:null,live_backend_browser_acceptance_verified:false,stage:"initialization",diagnostics:[],workspace_bootstrap:{},denials:[],external_assets:[]};
 mkdirSync(join(root,'artifacts'),{recursive:true});const save=()=>writeFileSync(output,JSON.stringify(evidence,null,2)+'\n');save();
 const stage=name=>{evidence.stage=name;save();};
 const diag=entry=>{if(evidence.diagnostics.length<6000)evidence.diagnostics.push(entry);else evidence.diagnostics_dropped=(evidence.diagnostics_dropped||0)+1;};
 const check=(ok,name)=>{assert.ok(ok,name);evidence.checks.push(name);save();console.log('R142_V13F_CHECK_PASS',name);};
 const exec=(cmd,args,input)=>{const r=spawnSync(cmd,args,{input,encoding:'utf8',shell:false,timeout:60000,maxBuffer:8*1024*1024,cwd:root});assert.ok(!r.error&&r.status===0,`Local ${cmd} command failed (exit ${r.status??'unknown'})`);return r.stdout.trim();};
 const sql=s=>exec('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],s+'\n');
 const ledger=()=>sql("select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations;");
 const json=s=>JSON.parse(sql(s));
 let vite,browser,ownerContext,viewerContext,initialLedger,loginPage,distDir;
 const pendingDenials=[];
 try{
  const lock=JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8'));
  for(const [p,v] of Object.entries(versions)){
   assert.equal(lock.packages['node_modules/'+p]?.version,v,p+' lock version');
   assert.equal(JSON.parse(readFileSync(join(root,'node_modules',p,'package.json'),'utf8')).version,v,p+' installed version');
  }
  evidence.lock_sha256=digest(readFileSync(join(root,'package-lock.json')));evidence.versions=versions;
  const audit=JSON.parse(readFileSync(join(root,'artifacts','r142-npm-audit-v11.json'),'utf8').replace(/^\uFEFF/,''));assert.equal(audit.metadata?.vulnerabilities?.total,0,'V11 audit evidence missing or not clean');
  check(true,'V11 installed versions and saved clean audit');
  initialLedger=ledger();check(initialLedger.split(',').length===507,'disposable 507-version ledger');
  const npx=process.platform==='win32'?process.execPath:'npx';
  const pre=process.platform==='win32'?[process.env.R142_NPX_CLI_JS]:[];
  assert.ok(pre.every(x=>x&&existsSync(x)),'npx entry point missing');
  const status=JSON.parse(exec(npx,[...pre,'--yes','supabase@2.121.0','--workdir',workdir,'status','-o','json']));
  const local=new URL(status.API_URL??status.api_url??'http://invalid.invalid');
  assert.equal(local.protocol,'http:');assert.ok(['127.0.0.1','localhost'].includes(local.hostname));assert.equal(local.port,'54321');assert.equal(local.pathname,'/');
  const ports=exec('docker',['port','supabase_kong_cp-tt-crm-02a8-replay','8000/tcp']);assert.match(ports,/:54321(?:\r?$)/m,'Local gateway port does not match disposable stack');
  const api='http://127.0.0.1:54321';
  const service=status.SERVICE_ROLE_KEY??status.service_role_key;
  const publicKey=status.PUBLISHABLE_KEY??status.ANON_KEY??status.publishable_key??status.anon_key;
  assert.ok(typeof service==='string'&&service.split('.').length===3,'Local CLI must provide legacy SERVICE_ROLE_KEY; no production key fallback');
  assert.ok(typeof publicKey==='string'&&publicKey.length>20,'Local public key missing');
  const payload=JSON.parse(Buffer.from(service.split('.')[1],'base64url').toString());assert.equal(payload.role,'service_role');
  check(true,'local gateway and local Auth administration credentials verified');
  const makeUser=async label=>{
   const email='r142-'+label+'-'+randomUUID()+'@example.com',password='LocalOnly!'+randomBytes(24).toString('hex');
   const r=await fetch(api+'/auth/v1/admin/users',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true,user_metadata:{display_name:'R142 disposable '+label}}),redirect:'error',signal:AbortSignal.timeout(30000)});
   assert.ok(r.ok,'Local Auth admin create '+label+' failed HTTP '+r.status);const body=await r.json();const id=body.id??body.user?.id;assert.match(id,uuid);return {id,email,password};
  };
  const owner=await makeUser('owner'),viewer=await makeUser('viewer');assert.notEqual(owner.id,viewer.id);
  const [board,group,item,col,destination,dgroup,dcol]=Array.from({length:7},()=>randomUUID());
  const w='00000000-0000-4000-8000-000000000001';
  sql(`BEGIN; SET LOCAL statement_timeout='30s';
  INSERT INTO public.workspace_members(workspace_id,user_id,active) VALUES(${q(w)},${q(owner.id)},true),(${q(w)},${q(viewer.id)},true) ON CONFLICT(workspace_id,user_id) DO UPDATE SET active=true;
  INSERT INTO public.apsyntra_crm_platform_roles(workspace_id,user_id,role,assigned_by) VALUES(${q(w)},${q(owner.id)},'admin',${q(owner.id)}),(${q(w)},${q(viewer.id)},'viewer',${q(owner.id)}) ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=excluded.role;
  INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by) VALUES(${q(board)},${q(w)},'Disposable R142 V12 source','Synthetic acceptance only',${q(owner.id)},${q(owner.id)}),(${q(destination)},${q(w)},'Disposable R142 V12 destination','Synthetic acceptance only',${q(owner.id)},${q(owner.id)});
  INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(${q(board)},${q(owner.id)},'owner',${q(owner.id)}),(${q(board)},${q(viewer.id)},'viewer',${q(owner.id)}),(${q(destination)},${q(owner.id)},'owner',${q(owner.id)}),(${q(destination)},${q(viewer.id)},'viewer',${q(owner.id)}) ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role;
  INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) VALUES(${q(group)},${q(board)},'Original V12 group',0,'#5b7cfa'),(${q(dgroup)},${q(destination)},'Destination group',0,'#5b7cfa');
  INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,position,created_by,updated_by) VALUES(${q(col)},${q(board)},'custom_v12_value','Value','text',0,${q(owner.id)},${q(owner.id)}),(${q(dcol)},${q(destination)},'custom_v12_value','Value','text',0,${q(owner.id)},${q(owner.id)});
  INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(${q(item)},${q(board)},${q(group)},'V12 parent',${q(owner.id)},${q(owner.id)});
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES(${q(item)},${q(col)},to_jsonb('V12 cell'::text),${q(owner.id)});
  NOTIFY pgrst,'reload schema'; COMMIT;`);
  check(sql(`select count(*) from public.profiles where id in (${q(owner.id)},${q(viewer.id)}) and status='active';`)==='2','synthetic active Auth-provisioned profiles');
  stage("local frontend setup");
  const configPath=resolve(root,'frontend','config.js').replaceAll('\\','/');
  let configServed=0;
  const {build,preview}=await import('vite');
  distDir=mkdtempSync(join(tmpdir(),'r142-v13f-dist-'));
  const localPlugin={name:'r142-local-config-only',enforce:'pre',transformIndexHtml(html){return localizeR142Policy(html,api);},load(id){if(id.split('?')[0].replaceAll('\\','/')!==configPath)return null;configServed++;return `export const SUPABASE_URL=${JSON.stringify(api)};export const SUPABASE_PUBLISHABLE_KEY=${JSON.stringify(publicKey)};export const APP_NAME='APSYNTRA CRM';`;}};
  // Same Vite base/input/build defaults as the pinned production Vite config,
  // but local config/CSP plugin and unique output directory; never deploy.
  await build({root,configFile:false,base:'./',plugins:[localPlugin],build:{outDir:distDir,emptyOutDir:true,rollupOptions:{input:resolve(root,'index.html')}}});
  const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);
  const assets=walk(distDir).filter(p=>/\.m?js$/.test(p));
  const contains=(needle)=>assets.some(p=>readFileSync(p,'utf8').includes(needle));
  assert.ok(configServed>0&&assets.length>0&&contains(api)&&contains(publicKey),'Local compiled config interception failed');
  evidence.compiled_css_assets=walk(distDir).filter(p=>/\.css$/.test(p)).map(p=>({name:p.split(/[\\/]/).at(-1),sha256:digest(readFileSync(p))}));
  evidence.floating_ui_local_candidates=['core','dom'].map(part=>{
   const packageFile=join(root,'node_modules','@floating-ui',part,'package.json');
   const assetFile=join(root,'node_modules','@floating-ui',part,'dist','floating-ui.'+part+'.umd.min.js');
   try{return {package:'@floating-ui/'+part,version:JSON.parse(readFileSync(packageFile,'utf8')).version,umd_min_available:existsSync(assetFile),umd_min_sha256:existsSync(assetFile)?digest(readFileSync(assetFile)):null};}
   catch{return {package:'@floating-ui/'+part,installed_at_root:false};}
  });
  evidence.compiled_js_asset_count=assets.length;
  evidence.compiled_index_sha256=digest(readFileSync(join(distDir,'index.html')));
  const previewServer=await preview({root,configFile:false,base:'./',build:{outDir:distDir},preview:{host:'127.0.0.1',port:0,strictPort:true,headers:{'Cache-Control':'no-store','Content-Security-Policy':`connect-src 'self' ${api} ws://127.0.0.1:54321; form-action 'self'; object-src 'none'; base-uri 'self'`}}});
  vite={close:()=>typeof previewServer.close==='function'?previewServer.close():new Promise((done,reject)=>{previewServer.httpServer.close(e=>e?reject(e):done());previewServer.httpServer.closeAllConnections?.();})};
  const address=previewServer.httpServer.address();assert.ok(address&&address.address==='127.0.0.1');const port=address.port;const origin='http://127.0.0.1:'+port;
  check(true,'temporary frontend config only targets disposable API');
  const servedHtml=await fetch(origin+'/',{redirect:'error'});assert.ok(servedHtml.ok);
  const servedText=await servedHtml.text();const servedMetas=[...servedText.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/?>/g)];
  assert.equal(servedMetas.length,1);assert.equal(servedMetas[0][1],originalPolicy.replaceAll('https://jtlusodorfnyzgyuewkz.supabase.co',api).replaceAll('wss://jtlusodorfnyzgyuewkz.supabase.co','ws://127.0.0.1:54321'));
  assert.ok(servedHtml.headers.get('content-security-policy')?.includes(api),'Local HTTP CSP missing');
  check(true,'served HTML CSP and HTTP CSP both permit disposable API');
  const {chromium}=await import('playwright');
  const executablePath=process.env.R142_BROWSER_EXE;
  assert.ok(executablePath&&existsSync(executablePath),'Set R142_BROWSER_EXE to verified local Chrome path');
  browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking','--disable-sync','--disable-extensions']});evidence.browser_version=browser.version();
  const allowed=new Set([origin,api]);
  const newContext=async actor=>{
   const c=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
   const classify=value=>{try{const u=new URL(value);if(u.origin===api)return {target:'local-api',...( /^\/rest\/v1\/rpc\/[a-z0-9_]{1,100}$/.test(u.pathname)?{rpc:u.pathname.split('/').at(-1)}:{}),endpoint:u.pathname==='/auth/v1/token'?'auth-token':u.pathname==='/auth/v1/health'?'auth-health':u.pathname==='/auth/v1/user'?'auth-user':u.pathname.startsWith('/rest/v1/rpc/')?'rpc':u.pathname.startsWith('/rest/v1/')?'rest':'other'};if(u.origin===origin)return {target:'local-frontend'};return {target:'external',host:u.hostname};}catch{return {target:'non-url'};}};
   await c.exposeBinding('r142CspDiagnostic',(_,data)=>{diag({type:'csp',directive:String(data.directive||'').slice(0,80),...classify(data.blockedURI)});});
   await c.addInitScript(()=>{document.addEventListener('securitypolicyviolation',e=>{void window.r142CspDiagnostic({directive:e.effectiveDirective,blockedURI:e.blockedURI});});});
   c.on('requestfailed',req=>diag({type:'request-failed',method:req.method(),...classify(req.url()),code:(req.failure()?.errorText||'').match(/net::ERR_[A-Z_]+/)?.[0]||'other'}));
   c.on('response',res=>{const x=classify(res.url());if(x.target!=='local-api')return;
    diag({type:'response',actor,method:res.request().method(),...x,status:res.status()});
    if(res.status()!==403||!x.rpc)return;
    const rec={actor,rpc:x.rpc,status:403,body_read:false};
    try{const args=res.request().postDataJSON();
     if(x.rpc==='native_application_board_context')rec.module=['time-tracker','tradelink','fueltrack-plus','fund-released-tracker'].includes(args?.p_module_id)?args.p_module_id:'other';
     if(x.rpc==='apsyntra_app_order_read')rec.requested_target_workspace=args?.p_workspace_id===w;
    }catch{}
    evidence.denials.push(rec);
    // Navigation may discard a response body; record that uncertainty instead of retrying it.
    const task=res.json().then(body=>{Object.assign(rec,classifyDenial(x.rpc,body));rec.body_read=true;}).catch(()=>{});
    pendingDenials.push(task);
   });
   c.on('page',p=>p.on('pageerror',e=>diag({type:'page-error',name:String(e.name||'Error').replace(/[^a-zA-Z]/g,'').slice(0,40)})));
   await c.route('**/*' ,async route=>{let u;try{u=new URL(route.request().url());}catch{return route.abort();}if(allowed.has(u.origin))return route.continue();evidence.blocked_external_requests++;diag({type:'external-blocked',...classify(u.href)});
    const known=['/@floating-ui/core@1.8.0/dist/floating-ui.core.umd.min.js','/@floating-ui/dom@1.8.0/dist/floating-ui.dom.umd.min.js','/three@0.170.0/build/three.module.js','/motion@12.38.0/dist/motion.js','/gsap@3.15.0/dist/gsap.min.js','/leaflet@1.9.4/dist/leaflet.js','/leaflet@1.9.4/dist/leaflet.css','/pixi.js@8.22.0/dist/pixi.min.mjs'];
    evidence.external_assets.push({actor,host:u.hostname,asset:u.hostname==='unpkg.com'&&known.includes(u.pathname)?u.pathname:'unclassified',resource_type:route.request().resourceType()});return route.abort();});
   await c.routeWebSocket('**/*',ws=>{const u=new URL(ws.url());if(u.hostname==='127.0.0.1'&&[String(port),'54321'].includes(u.port))ws.connectToServer();else{evidence.blocked_external_websockets++;ws.close();}});
   return c;
  };
  const routeFor=b=>origin+'/#/boards/'+b;
  const heading=p=>p.locator('.group-heading[data-group-id="'+group+'"]');
  const wait=async(fn,label)=>{const until=Date.now()+45000;while(Date.now()<until){if(await fn())return;await sleep(250);}throw Error('Timed out: '+label);};
  const rpc=async(p,name,action,stageLabel='RPC '+name)=>{stage(stageLabel);const pending=p.waitForResponse(r=>new URL(r.url()).origin===api&&new URL(r.url()).pathname==='/rest/v1/rpc/'+name&&r.request().method()==='POST',{timeout:45000});const [res]=await Promise.all([pending,action()]);evidence.rpc_responses.push({name,status:res.status()});save();assert.ok(res.ok(),name+' returned HTTP '+res.status());return res;};
  const signedReads=new WeakMap();
  const login=async(c,account,label)=>{
   stage(label+' login page');const p=await c.newPage();loginPage=p;p.setDefaultTimeout(45000);await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   stage(label+' browser gateway probe');const probe=await p.evaluate(async ({api,publicKey})=>{try{const r=await fetch(api+'/auth/v1/health',{headers:{apikey:publicKey},signal:AbortSignal.timeout(10000)});return {status:r.status};}catch(e){return {status:0,error:e.name};}},{api,publicKey});
   evidence[label+'_gateway_probe']=probe;save();assert.ok(probe.status>0,label+' browser cannot reach local API (CSP/CORS/network)');
   check(true,label+' browser receives local gateway HTTP response');
   stage(label+' password authentication');
   await p.locator('#login-form #email').fill(account.email);await p.locator('#login-form #password').fill(account.password);
   const sign=p.waitForResponse(r=>new URL(r.url()).origin===api&&new URL(r.url()).pathname==='/auth/v1/token'&&r.request().method()==='POST',{timeout:45000});
   const [res]=await Promise.all([sign,p.locator('#login-submit').click()]);assert.ok(res.ok(),'Local sign in failed HTTP '+res.status());
   // Read only synthetic login response, never serialize credentials or access tokens.
   const session=await res.json();const token=String(session.access_token||'');const claim=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());assert.equal(claim.sub,account.id);assert.match(claim.session_id,uuid);
   assert.equal(sql(`select count(*) from auth.sessions where id=${q(claim.session_id)} and user_id=${q(account.id)};`),'1');
   check(true,label+' real Auth password response and persisted session');stage(label+' board bootstrap');
   await p.locator('#login-form').waitFor({state:'hidden'});
   // Test setup uses the same real signed selection RPC as the application's workspace selector.
   // No service-role calls, direct session-choice writes, preference injection or mocked responses.
   stage(label+' signed workspace selection');
   const scope=evidence.workspace_bootstrap[label]={};
   const signedRead=async(name,args={})=>{
    const response=await fetch(api+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(30000)});
    const body=await response.json();
    diag({type:'signed-setup-response',actor:label,rpc:name,status:response.status,...(!response.ok&&typeof body?.code==='string'&&/^[A-Z0-9]{5,12}$/.test(body.code)?{code:body.code}:{})});save();
    assert.ok(response.ok,label+' '+name+' HTTP '+response.status);return body;
   };
   const signedRaw=async(name,args={})=>{const r=await fetch(api+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(30000)});const b=await r.json();return {status:r.status,code:b?.code??null};};
   const storage=async(method,path,bytes,mime="text/plain")=>{const encoded=path.split('/').map(encodeURIComponent).join('/');const endpoint=method==='GET'?'/storage/v1/object/authenticated/work-board-files/'+encoded:method==='DELETE'?'/storage/v1/object/work-board-files':'/storage/v1/object/work-board-files/'+encoded;return fetch(api+endpoint,{method,headers:{apikey:publicKey,Authorization:'Bearer '+token,...(method==='POST'?{'Content-Type':mime,'x-upsert':'false'}:method==='DELETE'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:bytes}:method==='DELETE'?{body:JSON.stringify({prefixes:[path]})}:{}),redirect:'error',signal:AbortSignal.timeout(30000)});};
   signedReads.set(p,{actor:label,read:signedRead,raw:signedRaw,storage});
   const before=await signedRead('wm_auth_access_context');
   assert.equal(before.user_id,account.id);assert.equal(before.profile?.status,'active');assert.match(before.workspace_id,uuid);
   scope.initial_workspace_is_target=before.workspace_id===w;save();
   if(before.workspace_id!==w){
    const receipt=await signedRead('wm_ws01_select',{p_workspace_id:w,p_expected_workspace_id:before.workspace_id});
    assert.equal(receipt.workspaceId,w);assert.equal(receipt.previousWorkspaceId,before.workspace_id);assert.equal(receipt.switched,true);
    scope.signed_selection_performed=true;
   }else scope.signed_selection_performed=false;
   const after=await signedRead('wm_auth_access_context');assert.equal(after.user_id,account.id);assert.equal(after.workspace_id,w);assert.equal(after.profile?.status,'active');
   const appOrder=await signedRead('apsyntra_app_order_read',{p_workspace_id:w});assert.equal(appOrder.workspaceId,w);assert.equal(appOrder.contract,'apsyntra-app-order-v1');scope.signed_app_order_read_verified=true;
   scope.authoritative_scope_verified=true;save();check(true,label+' signed Work Management scope confirmed');
   stage(label+' signed board preflight');
   const boards=await signedRead('wm_list_boards',{p_status:'active'});assert.ok(Array.isArray(boards)&&boards.some(b=>b.id===board),label+' board missing from signed catalog');
   assert.equal(await signedRead('work_board_access',{p_board_id:board,p_required:'view'}),true);
   assert.equal(await signedRead('work_board_access',{p_board_id:board,p_required:'edit'}),label==='owner');
   const shell=await signedRead('wm_get_board_shell',{p_board_id:board});assert.equal(shell.board?.id,board);assert.equal(shell.board?.workspace_id,w);assert.ok(shell.groups?.some(g=>g.id===group),label+' group missing from signed shell');
   scope.catalog_board_group_and_role_verified=true;save();check(true,label+' signed board catalog, shell and role confirmed');
   // Force a document navigation (not only a hash change) so the actual shell
   // restores the session and reads the new server-authoritative context.
   stage(label+' board bootstrap');
   await p.goto(origin+'/?r142-signed=1#/boards/'+board,{waitUntil:'domcontentloaded'});
   await heading(p).waitFor({state:'visible'});scope.actual_board_rendered=true;save();return p;
  };
  const openDrawer=async(p)=>{const b=p.locator('button.mb129-item-expand[data-id="'+item+'"]');await b.hover();await b.click();await p.locator('.mb129-drawer').waitFor({state:'visible'});};
  ownerContext=await newContext('owner');const p=await login(ownerContext,owner,'owner');check(true,'owner actual login and ordinary board loaded');
  await heading(p).locator('.mb123-group-title').click();const field=heading(p).locator('input[name="title"]');await field.fill('Saved V12 group');await heading(p).locator('[data-mb125-trigger]').click();await heading(p).locator('[data-mb125-pick="#00c875"]').click();await rpc(p,'wm_r142_group_appearance_v1',()=>field.press('Enter'));
  await wait(()=>sql(`select count(*) from public.work_board_groups where id=${q(group)} and title='Saved V12 group' and accent_color='#00c875';`)==='1','appearance database readback');
  await p.reload({waitUntil:'domcontentloaded'});await heading(p).locator('.mb123-group-title').waitFor({state:'visible'});assert.equal(await heading(p).locator('.mb123-group-title').innerText(),'Saved V12 group');assert.equal(await heading(p).getAttribute('data-mb125-color'),'#00c875');check(true,'group title and accent persisted across reload');
  await openDrawer(p);const text='V12 signed update <b>plain text</b>';await p.locator('[data-r142-update-form] textarea').fill(text);await rpc(p,'wm_r142_item_update_post_v1',()=>p.locator('[data-r142-post]').click());
  await wait(()=>sql(`select count(*) from public.work_board_item_updates where item_id=${q(item)} and board_id=${q(board)} and created_by=${q(owner.id)} and body=${q(text)};`)==='1','posted update database readback');
  await p.reload({waitUntil:'domcontentloaded'});await heading(p).waitFor();await openDrawer(p);await p.locator('[data-r142-update-list] li').filter({hasText:text}).waitFor();assert.equal(await p.locator('[data-r142-update-list] b').count(),0);check(true,'item update signed author and escaped text persisted across reload');
  await p.locator('[data-mb129-close]').click();await p.locator('[data-r135-toggle="'+item+'"]').click();const add=p.locator('[data-r135-add] input');await add.fill('V12 original child');await rpc(p,'wm_board_subitems_mutate_v1',()=>add.press('Enter'));
  const child=json(`select to_jsonb(s) from private.wm_board_subitems_v1 s where parent_id=${q(item)} and title='V12 original child';`);assert.match(child.id,uuid);assert.equal(child.created_by,owner.id);
  const childRow=p.locator('[data-r135-id="'+child.id+'"]');await childRow.locator('[data-r135-action="title"]').click();await p.locator('.r135-title-edit').fill('V12 renamed child');await rpc(p,'wm_board_subitems_mutate_v1',()=>p.locator('.r135-title-edit').press('Enter'));
  await wait(()=>sql(`select count(*) from private.wm_board_subitems_v1 where id=${q(child.id)} and parent_id=${q(item)} and title='V12 renamed child';`)==='1','child title persisted');
  await p.reload({waitUntil:'domcontentloaded'});await heading(p).waitFor();await p.locator('[data-r135-toggle="'+item+'"]').click();await p.locator('[data-r135-id="'+child.id+'"] [data-r135-action="title"]').filter({hasText:'V12 renamed child'}).waitFor();check(true,'subitem create edit identity and persistence across reload');
  viewerContext=await newContext('viewer');const v=await login(viewerContext,viewer,'viewer');check(true,'viewer actual login and board read');
  assert.equal(await heading(v).locator('.mb123-group-title').count(),0);await openDrawer(v);await v.locator('[data-r142-update-list] li').filter({hasText:text}).waitFor();assert.equal(await v.locator('[data-r142-update-form]').count(),0);await v.locator('[data-mb129-close]').click();await v.locator('[data-r135-toggle="'+item+'"]').click();await v.locator('[data-r135-id="'+child.id+'"]').waitFor();assert.ok(await v.locator('[data-r135-add] input').isDisabled());assert.ok(await v.locator('[data-r135-id="'+child.id+'"] [data-r135-action="title"]').isDisabled());check(true,'viewer reads persisted data without mutation controls');

  // V13F: the previous owner/viewer flow must pass before extending coverage.
  // Destination has the identical direct membership audience required by R142-B.
  evidence.extended_checks=[];const extended=(name)=>{evidence.extended_checks.push(name);check(true,name);};
  const groupHeading=(page,id)=>page.locator('.group-heading[data-group-id="'+id+'"]');
  // Separate a real document navigation from the independent signed shell read.
  // Never retrieve a CDP response body captured across a document navigation.
  let readbackSequence=0;
  evidence.fresh_readbacks=[];
  const reloadBoard=async(page,b,g,expectedGroups=null)=>{
   loginPage=page;
   const signed=signedReads.get(page);assert.ok(signed,'Missing signed readback session');
   const seq=++readbackSequence;
   const previousStage=evidence.stage;
   stage(signed.actor+' fresh document navigation '+seq);
   const url=origin+'/?r142-signed=1&r142-readback='+String(seq)+'#/boards/'+b;
   const nav=await page.goto(url,{waitUntil:'domcontentloaded'});
   assert.ok(nav?.ok(),'Expected a fresh successful document navigation');
   const navUrl=new URL(nav.url());assert.equal(navUrl.origin,origin);assert.equal(navUrl.searchParams.get('r142-readback'),String(seq));
   await groupHeading(page,g).waitFor({state:'visible'});
   stage(signed.actor+' independent signed shell readback '+seq);
   const shell=await signed.read('wm_get_board_shell',{p_board_id:b});
   const ids=validateReadbackShell(shell,b,g,expectedGroups);
   stage(signed.actor+' exact rendered group readback '+seq);
   await waitForGroupSet(page,b,ids);
   evidence.fresh_readbacks.push({sequence:seq,actor:signed.actor,document_navigation_verified:true,signed_shell_verified:true,exact_dom_group_set_verified:true,group_count:ids.length});save();
   stage(previousStage);
  };
  const waitForGroupSet=async(page,b,ids)=>{
   const expected=[...ids].sort();
   await page.waitForFunction(({b,expected})=>{
    const actual=[...document.querySelectorAll('.group-heading[data-group-id]')].map(x=>x.dataset.groupId).sort();
    return location.hash==='#/boards/'+b&&actual.length===expected.length&&actual.every((x,i)=>x===expected[i]);
   },{b,expected},{timeout:45000});
   for(const id of expected)await groupHeading(page,id).waitFor({state:'visible'});
  };
  evidence.group_menu_geometry=[];
  const groupMenu=async(page,id,key)=>{
   const head=groupHeading(page,id),menu=head.locator('details.mb123-group-menu'),summary=menu.locator('summary');
   const trigger=menu.locator('[data-mb126-sub="'+key+'"]'),panel=menu.locator('[data-mb126-panel="'+key+'"]');
   const attempt={stage:evidence.stage,key,steps:[],completed:false};evidence.group_menu_geometry.push(attempt);save();
   const record=async(step,includeRules=false)=>{
    try{const geometry=await head.evaluate(captureGroupMenuGeometry,{key,includeRules},{timeout:3000});attempt.steps.push({step,geometry});}catch{attempt.steps.push({step,geometry_unavailable:true});}save();
   };
   await record('before_heading_hover');
   try{
    await head.hover();await record('after_heading_hover');
    await summary.hover();await summary.click({trial:true});await record('summary_click_actionable');
    await summary.click();await menu.waitFor({state:'visible'});
    // Require the actual measured foreground route, not a CSS-only fallback.
    const popover=menu.locator('.mb123-group-options:popover-open:not(.aps-foreground-pending)');
    await popover.waitFor({state:'visible',timeout:5000});
    await trigger.waitFor({state:'visible'});await record('menu_open_before_trigger_hover');
    const before=await head.evaluate(captureGroupMenuGeometry,{key});
    const inside=(info,v)=>!!info&&info.rect.width>0&&info.rect.height>0&&info.rect.left>=-1&&info.rect.top>=-1&&info.rect.right<=v.width+1&&info.rect.bottom<=v.height+1;
    assert.ok(before.parent_top_layer&&inside(before.parent_popover,before.viewport),'Measured group popover is not fully inside viewport');
    await trigger.hover({trial:true});await record('trigger_hover_actionable');
    await trigger.hover();await panel.waitFor({state:'visible'});await record('submenu_visible');
    const after=await head.evaluate(captureGroupMenuGeometry,{key});
    assert.ok(after.panel_top_layer&&inside(after.panel,after.viewport),'Group submenu is not fully inside viewport');
    attempt.completed=true;save();return menu;
   }catch(err){await record('failure',true);throw err;}
  };
  stage('owner original update identity snapshot');
  assert.equal(sql(`select data_type from information_schema.columns where table_schema='public' and table_name='work_board_item_updates' and column_name='id';`),'bigint');
  const originalUpdate=json(`select to_jsonb(u)||jsonb_build_object('id',u.id::text) from public.work_board_item_updates u where item_id=${q(item)} and body=${q(text)};`);
  assertUpdateIdentity(originalUpdate.id);
  assert.equal(originalUpdate.created_by,owner.id);assert.equal(originalUpdate.board_id,board);assert.equal(originalUpdate.item_id,item);
  evidence.update_identity_contract='postgresql-bigint-decimal-string';save();
  extended('original update identity verified as lossless bigint decimal text');
  const copies=[];
  for(const mode of ['items','updates']){
   loginPage=p;stage('owner duplicate '+mode);
   await reloadBoard(p,board,group);
   const menu=await groupMenu(p,group,'duplicate');
   const res=await rpc(p,'wm_group_operation_v1',()=>menu.locator('[data-action="group-duplicate"][data-mode="'+mode+'"]').click());
   stage('owner duplicate '+mode+' receipt and database readback');
   const receipt=await res.json();assert.equal(receipt.sourceGroupId,group);assert.equal(receipt.action,mode);assert.equal(receipt.destinationId,board);assert.match(receipt.groupId,uuid);assert.notEqual(receipt.groupId,group);
   const cg=receipt.groupId;assert.ok(!copies.some(x=>x.group===cg));
   const grp=json(`select to_jsonb(g) from public.work_board_groups g where id=${q(cg)};`);
   assert.equal(grp.board_id,board);assert.equal(grp.title,'Duplicate of Saved V12 group');assert.equal(grp.accent_color,'#00c875');
   const ci=json(`select to_jsonb(i) from public.work_board_items i where group_id=${q(cg)};`);assert.match(ci.id,uuid);assert.notEqual(ci.id,item);assert.equal(ci.title,'V12 parent');assert.equal(ci.board_id,board);
   const cs=json(`select to_jsonb(s) from private.wm_board_subitems_v1 s where parent_id=${q(ci.id)} and archived_at is null;`);assert.match(cs.id,uuid);assert.notEqual(cs.id,child.id);assert.equal(cs.title,'V12 renamed child');
   assert.ok(!copies.some(x=>x.item===ci.id||x.child===cs.id));
   assert.equal(sql(`select count(*) from public.work_board_item_values where item_id=${q(ci.id)} and column_id=${q(col)} and value=to_jsonb('V12 cell'::text);`),'1');
   assert.equal(sql(`select count(*) from public.work_board_item_updates where item_id=${q(ci.id)};`),mode==='updates'?'1':'0');
   if(mode==='updates'){
    const cu=json(`select to_jsonb(u)||jsonb_build_object('id',u.id::text) from public.work_board_item_updates u where item_id=${q(ci.id)};`);
    assertUpdateIdentity(cu.id);assert.notEqual(cu.id,originalUpdate.id);assert.equal(cu.body,originalUpdate.body);assert.equal(cu.created_by,originalUpdate.created_by);assert.equal(cu.created_at,originalUpdate.created_at);
   }
   const expectedCopyGroups=[group,...copies.map(c=>c.group),cg];
   await reloadBoard(p,board,cg,expectedCopyGroups);
   assert.equal(await groupHeading(p,cg).getAttribute('data-mb125-color'),'#00c875');
   await p.locator('[data-r135-toggle="'+ci.id+'"]').click();await p.locator('[data-r135-id="'+cs.id+'"]').waitFor();
   copies.push({group:cg,item:ci.id,child:cs.id,mode});
   extended('duplicate '+mode+' persists distinct group parent child and cell with correct update policy');
  }
  evidence.copy_modes=copies.map(x=>x.mode);save();
  loginPage=v;stage('viewer group controls');
  await reloadBoard(v,board,group);
  assert.equal(await groupHeading(v,group).locator('[data-action="group-duplicate"],[data-mb126-sub="duplicate"],[data-r141-transfer]').count(),0);
  extended('viewer cannot invoke duplicate or transfer controls');
  loginPage=p;stage('owner transfer destination discovery');
  await reloadBoard(p,board,group);
  const moveMenu=await groupMenu(p,group,'move');
  const discovery=p.waitForResponse(r=>new URL(r.url()).origin===api&&new URL(r.url()).pathname==='/rest/v1/rpc/wm_group_destinations_v1'&&r.request().method()==='POST',{timeout:45000});
  const [discovered]=await Promise.all([discovery,moveMenu.locator('[data-mb126-choose]').click()]);
  assert.ok(discovered.ok());const eligible=await discovered.json();assert.equal(eligible.groupId,group);assert.ok(eligible.destinations.includes(destination));
  const picker=moveMenu.locator('[data-mb126-panel="boards"]');
  const dest=picker.locator('[data-action="group-move-board"][data-destination="'+destination+'"]');await dest.waitFor({state:'visible'});
  await picker.locator('[data-mb126-search]').fill('No matching V13F board');await dest.waitFor({state:'hidden'});
  await picker.locator('[data-mb126-clear]').click();await dest.waitFor({state:'visible'});
  extended('signed transfer destination discovery and search filtering');
  stage('owner transfer');
  p.once('dialog',async dialog=>{if(dialog.type()==='confirm')await dialog.accept();else await dialog.dismiss();});
  const transfer=await rpc(p,'wm_group_operation_v1',()=>dest.click());const moved=await transfer.json();
  loginPage=p;stage('owner transfer receipt and database readback');
  assert.equal(moved.groupId,group);assert.equal(moved.sourceGroupId,group);assert.equal(moved.destinationId,destination);assert.equal(moved.action,'move');
  assert.equal(sql(`select count(*) from public.work_board_groups where id=${q(group)} and board_id=${q(destination)} and accent_color='#00c875';`),'1');
  assert.equal(sql(`select count(*) from public.work_board_items where id=${q(item)} and group_id=${q(group)} and board_id=${q(destination)};`),'1');
  assert.equal(sql(`select count(*) from public.work_board_item_values where item_id=${q(item)} and column_id=${q(dcol)} and value=to_jsonb('V12 cell'::text);`),'1');
  assert.equal(sql(`select count(*) from public.work_board_item_values where item_id=${q(item)} and column_id=${q(col)};`),'0');
  assert.equal(sql(`select count(*) from public.work_board_item_updates where id=${q(originalUpdate.id)} and item_id=${q(item)} and board_id=${q(destination)} and created_by=${q(owner.id)};`),'1');
  assert.equal(sql(`select count(*) from private.wm_board_subitems_v1 where id=${q(child.id)} and parent_id=${q(item)} and title='V12 renamed child';`),'1');
  assert.equal(sql(`select count(*) from public.work_board_groups where board_id=${q(board)};`),'2');
  evidence.transfer_database_verified=true;save();
  extended('transfer database identity cell mapping and source group count verified');
  // The app's own loadBoard() must finish before testing removal; no repeat mutation.
  loginPage=p;stage('owner transfer automatic source board refresh');
  const sourceIds=copies.map(c=>c.group);
  await waitForGroupSet(p,board,sourceIds);
  assert.equal(await groupHeading(p,group).count(),0,'Moved group remains in source DOM after automatic refresh');
  evidence.transfer_automatic_source_refresh_verified=true;save();
  extended('source board automatically refreshes to exactly the two copies');
  stage('owner transfer fresh source board readback');
  await reloadBoard(p,board,copies[0].group,sourceIds);
  assert.equal(await groupHeading(p,group).count(),0,'Moved group remains in source DOM after fresh navigation');
  evidence.transfer_fresh_source_readback_verified=true;save();
  stage('owner transfer destination readback');
  await reloadBoard(p,destination,group,[dgroup,group]);await openDrawer(p);await p.locator('[data-r142-update-list] li').filter({hasText:text}).waitFor();await p.locator('[data-mb129-close]').click();
  await p.locator('[data-r135-toggle="'+item+'"]').click();await p.locator('[data-r135-id="'+child.id+'"]').waitFor();
  extended('transfer preserves original identities update author cell mapping and destination browser readback');
  stage('viewer transfer destination readback');await reloadBoard(v,destination,group,[dgroup,group]);await openDrawer(v);await v.locator('[data-r142-update-list] li').filter({hasText:text}).waitFor();
  assert.equal(await v.locator('[data-r142-update-form]').count(),0);await v.locator('[data-mb129-close]').click();
  await v.locator('[data-r135-toggle="'+item+'"]').click();await v.locator('[data-r135-id="'+child.id+'"]').waitFor();
  assert.ok(await v.locator('[data-r135-id="'+child.id+'"] [data-r135-action="title"]').isDisabled());
  extended('viewer reads transferred records without write controls');
  loginPage=p;stage('owner subitem status');
  const movedChild=p.locator('[data-r135-id="'+child.id+'"]');
  await movedChild.locator('[data-r135-action="status"]').click();
  await rpc(p,'wm_board_subitems_mutate_v1',()=>p.locator('.r135-status [data-r135-status="done"]').click());
  await wait(()=>sql(`select count(*) from private.wm_board_subitems_v1 where id=${q(child.id)} and status='done';`)==='1','status persisted');
  await reloadBoard(p,destination,group);await p.locator('[data-r135-toggle="'+item+'"]').click();
  await movedChild.locator('[data-r135-action="status"]').filter({hasText:'Done'}).waitFor();
  extended('subitem status persists across reload after transfer');
  for(const [idx,action] of ['archive','delete'].entries()){
   const copy=copies[idx];
   loginPage=p;stage('owner subitem '+action);
   await reloadBoard(p,board,copy.group);await p.locator('[data-r135-toggle="'+copy.item+'"]').click();
   const row=p.locator('[data-r135-id="'+copy.child+'"]');await row.locator('[data-r135-action="menu"]').hover();await row.locator('[data-r135-action="menu"]').click();
   const actionButton=p.locator('.r135-menu[role="menu"] [data-r135-action="'+action+'"]');
   p.once('dialog',async dialog=>{if(dialog.type()==='confirm')await dialog.accept();else await dialog.dismiss();});
   await rpc(p,'wm_board_subitems_mutate_v1',()=>actionButton.click());
   if(action==='archive')assert.equal(sql(`select count(*) from private.wm_board_subitems_v1 where id=${q(copy.child)} and archived_at is not null;`),'1');
   else assert.equal(sql(`select count(*) from private.wm_board_subitems_v1 where id=${q(copy.child)};`),'0');
   await reloadBoard(p,board,copy.group);await p.locator('[data-r135-toggle="'+copy.item+'"]').click();
   await p.locator('.r135-panel .r135-grid').waitFor();assert.equal(await p.locator('[data-r135-id="'+copy.child+'"]').count(),0);
   assert.equal(sql(`select count(*) from private.wm_board_subitems_v1 where id=${q(child.id)} and archived_at is null;`),'1');
   extended('subitem '+action+' persists on copy without mutating transferred original');
  }

  stage('column description signed browser acceptance');
  evidence.column_description_checks=[];
  const metadataCheck=name=>{evidence.column_description_checks.push(name);check(true,name);};
  const srcGroups=copies.map(x=>x.group);
  const header=(page)=>page.locator('table[data-group-id="'+srcGroups[0]+'"] th[data-column-key="col:'+col+'"]');
  const indicator=page=>header(page).locator('.mb118-column-info');
  const menuAction=page=>page.locator('#board-header-context-menu [data-mb109-action="description"]');
  // Desktop column controls deliberately have pointer-events:none until the
  // parent header is hovered/focused. Reveal through real pointer movement,
  // then require ordinary Playwright hit-testing; never force or dispatch click.
  evidence.column_menu_hit_tests=[];
  const openSettings=async page=>{
   loginPage=page;const actor=page===p?'owner':'viewer';stage(actor+' reveal column menu');
   const cell=header(page),trigger=cell.locator('.board-column-more');
   const snapshot=()=>trigger.evaluate(el=>{
    const r=el.getBoundingClientRect(),s=getComputedStyle(el),th=el.closest('th');
    const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return {header_hovered:!!th?.matches(':hover'),pointer_events:s.pointerEvents,opacity:s.opacity,
     width:r.width,height:r.height,center_hits_trigger:!!top&&el.contains(top),
     top_tag:top?.tagName??null,top_class:typeof top?.className==='string'?top.className:null};
   });
   await trigger.waitFor({state:'visible'});
   const attempt={actor,before:await snapshot(),after:null,clicked:false};evidence.column_menu_hit_tests.push(attempt);save();
   try{
    await cell.hover();
    attempt.after=await snapshot();save();
    await trigger.click({trial:true,timeout:10000});
    attempt.after=await snapshot();save();
    assert.equal(attempt.after.pointer_events,'auto','Column menu pointer events remain disabled after header hover');
    assert.ok(attempt.after.center_hits_trigger,'Column menu center is intercepted after header hover');
    await trigger.click();attempt.clicked=true;save();
   }catch(err){try{attempt.after=await snapshot();save();}catch{}throw err;}
   await page.locator('#board-header-context-menu [data-mb109-sub="settings"]').hover();
   await page.locator('#board-header-context-menu [data-mb109-menu="settings"]').waitFor({state:'visible'});
  };
  const openEditor=async()=>{
   await openSettings(p);await menuAction(p).click();
   const dialog=p.locator('.mb117-description');await dialog.waitFor({state:'visible'});
   await p.waitForFunction(()=>{const el=document.querySelector('.mb117-description [data-desc-save]');return !!el&&!el.disabled;});
   return dialog;
  };
  const saveDescription=async(dialog,value)=>{
   stage('owner column description save');
   await dialog.locator('textarea').fill(value);
   const response=p.waitForResponse(r=>new URL(r.url()).origin===api&&new URL(r.url()).pathname==='/rest/v1/rpc/wm_board_column_description'&&r.request().method()==='POST'&&r.request().postDataJSON()?.p_action==='save'&&r.request().postDataJSON()?.p_column_id===col,{timeout:45000});
   const [res]=await Promise.all([response,dialog.locator('[data-desc-save]').click()]);
   evidence.rpc_responses.push({name:'wm_board_column_description',status:res.status()});save();assert.ok(res.ok(),'Description save HTTP '+res.status());
   await dialog.waitFor({state:'detached'});
   const stored=json(`select coalesce((select to_jsonb(description) from private.wm_column_descriptions where column_id=${q(col)}),'null'::jsonb);`);
   assert.equal(stored,value||null,'Description database readback mismatch');
  };
  const readDescription=async(page,value)=>{
   const signed=signedReads.get(page);const shell=await signed.read('wm_get_board_shell',{p_board_id:board});
   const result=await signed.read('wm_board_column_descriptions_read',{p_board_id:board,p_expected_updated_at:shell.board.updated_at});
   assert.equal(result.board_id,board);assert.deepEqual(result.descriptions,value?[{column_id:col,description:value}]:[]);
  };
  const showDescription=async(page,value)=>{
   await indicator(page).waitFor({state:'visible'});
   assert.equal(await indicator(page).getAttribute('data-aps-board-tip'),value);
   await indicator(page).hover();const tip=page.locator('.aps-board-quick-tooltip[data-column-description][data-visible]');
   await tip.waitFor({state:'visible'});assert.equal(await tip.textContent(),value);assert.equal(await tip.locator('b').count(),0);
  };
  await reloadBoard(p,board,srcGroups[0],srcGroups);
  await readDescription(p,'');
  assert.equal(await indicator(p).count(),0);
  let dialog=await openEditor();assert.equal(await dialog.locator('textarea').inputValue(),'');
  const description='V13F metadata <b>plain text</b>';
  await saveDescription(dialog,description);
  await reloadBoard(p,board,srcGroups[0],srcGroups);await readDescription(p,description);await showDescription(p,description);
  metadataCheck('owner saves description and reads escaped tooltip after fresh navigation');
  await reloadBoard(v,board,srcGroups[0],srcGroups);await readDescription(v,description);await showDescription(v,description);
  await openSettings(v);const viewerAction=v.locator('#board-header-context-menu [data-mb109-menu="settings"] button').filter({hasText:'Add column description'});
  await viewerAction.waitFor({state:'visible'});assert.equal(await viewerAction.getAttribute('aria-disabled'),'true');assert.equal(await menuAction(v).count(),0);await v.keyboard.press('Escape');
  metadataCheck('viewer reads description and cannot edit it through column menu');
  dialog=await openEditor();assert.equal(await dialog.locator('textarea').inputValue(),description);
  const revised='V13F revised metadata';await saveDescription(dialog,revised);
  await reloadBoard(p,board,srcGroups[0],srcGroups);await readDescription(p,revised);await showDescription(p,revised);
  metadataCheck('owner edits existing description and revised value persists');
  dialog=await openEditor();assert.equal(await dialog.locator('textarea').inputValue(),revised);
  await dialog.locator('textarea').fill('Discard this draft');await dialog.locator('[data-desc-cancel]').click();await dialog.waitFor({state:'detached'});await readDescription(p,revised);
  metadataCheck('cancel leaves saved description unchanged');
  dialog=await openEditor();await saveDescription(dialog,'');
  for(const page of [p,v]){
   const pending=page.waitForResponse(r=>new URL(r.url()).origin===api&&new URL(r.url()).pathname==='/rest/v1/rpc/wm_board_column_descriptions_read'&&r.request().method()==='POST'&&r.request().postDataJSON()?.p_board_id===board&&r.status()===200,{timeout:45000});
   await Promise.all([pending,reloadBoard(page,board,srcGroups[0],srcGroups)]);await readDescription(page,'');await indicator(page).waitFor({state:'detached'});
  }
  metadataCheck('cleared description removes metadata and owner/viewer indicators');
  const descriptionReads=evidence.diagnostics.filter(x=>x.type==='response'&&x.rpc==='wm_board_column_descriptions_read');
  evidence.column_description_read_http={total:descriptionReads.length,ok:descriptionReads.filter(x=>x.status===200).length,not_found:descriptionReads.filter(x=>x.status===404).length};
  assert.ok(!evidence.diagnostics_dropped,'Diagnostic evidence truncated');
  assert.ok(evidence.column_description_read_http.ok>0,'No successful application batch description read');
  assert.equal(evidence.column_description_read_http.not_found,0,'Column description read still returns 404');
  metadataCheck('application description batch reads succeed without HTTP 404');
  evidence.column_description_browser_verified=true;

  stage('R143B signed recovery lifecycle');
  const emptyGroup=randomUUID(),emptyName='R143B empty '+emptyGroup.slice(0,8);
  sql(`INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) SELECT ${q(emptyGroup)},${q(board)},${q(emptyName)},coalesce(max(position),-1)+1,'#00c875' FROM public.work_board_groups WHERE board_id=${q(board)};`);
  const withEmpty=[...srcGroups,emptyGroup];
  await reloadBoard(p,board,srcGroups[0],withEmpty);
  await reloadBoard(v,board,srcGroups[0],withEmpty);
  const openGroup=async(page,id)=>{const h=groupHeading(page,id);await h.hover();await h.locator('details.mb123-group-menu summary').click();await h.locator('.mb123-group-options:popover-open').waitFor({state:'visible'});return h;};
  const vg=await openGroup(v,emptyGroup);assert.equal(await vg.locator('[data-action="group-delete-empty"],[data-action="group-archive-empty"]').count(),0,'Viewer lifecycle menu must be disabled');await v.keyboard.press('Escape');
  const populated=await openGroup(p,srcGroups[0]);assert.equal(await populated.locator('[data-action="group-delete-empty"],[data-action="group-archive-empty"]').count(),2,'Populated group lifecycle actions must be enabled for owner');await p.keyboard.press('Escape');
  const openHistory=async(page,mode)=>{await page.locator('.mb-board-options-trigger').click();const branch=page.locator('#mb-board-options-panel [data-mb-option-branch="archive"]');await branch.hover();const button=page.locator('#mb-options-archive [data-mb-option-local="'+(mode==='archive'?'archived-history':'trash-history')+'"]');if(!await button.isVisible())await branch.click();await button.click();const d=page.locator('dialog.mb-ah-dialog[open]');await d.waitFor({state:'visible'});return d;};
  for(const mode of ['archive','trash']){
   const h=await openGroup(p,emptyGroup);const button=h.locator('[data-action="group-'+(mode==='archive'?'archive':'delete')+'-empty"]');await button.click();const submit=p.locator('#modal-form button[type="submit"]');await submit.waitFor({state:'visible'});
   await rpc(p,'wm_r143_group_lifecycle_v2',()=>submit.click(),'R143B1 '+mode+' mutation RPC');
   await wait(()=>sql(`select count(*) from private.wm_r143_group_recovery_v2 where group_id=${q(emptyGroup)} and lifecycle=${q(mode)};`)==='1','R143B persisted '+mode);
   assert.equal(sql(`select count(*) from public.work_board_groups where id=${q(emptyGroup)} and board_id=${q(board)};`),'1','Empty group must remain in place');
   await groupHeading(p,emptyGroup).waitFor({state:'detached'});
   evidence.recovery_steps.push({mode,mutation_persisted:true,group_detached:true});save();
   await reloadBoard(p,board,srcGroups[0],srcGroups);
   stage('R143B1 '+mode+' history read');
   const d=await openHistory(p,mode);const row=d.locator('tr').filter({hasText:emptyName});await row.waitFor({state:'visible'});
   assert.ok((await row.innerText()).includes('Group'),'Group record type missing');
   if(mode==='trash'){await row.locator('[data-ah-actions]').click();assert.ok(await d.locator('[data-ah-delete]').isDisabled(),'Group permanent deletion must be disabled');}
   evidence.recovery_steps.push({mode,history_row_visible:true});save();
   const restoreButton=mode==='archive'?row.locator('[data-ah-restore]'):d.locator('.mb-ah-row-menu [data-ah-restore]');
   await rpc(p,'wm_r143_group_lifecycle_v2',async()=>{
    await acceptR143RestoreConfirmation(p,emptyName,()=>restoreButton.click());
    evidence.restore_confirmations.push({mode,fixture:'empty',expected_native_confirm_accepted:true});save();
   },'R143B1 '+mode+' restore RPC');
   stage('R143B1 '+mode+' database restore readback');
   await wait(()=>sql(`select count(*) from public.work_board_groups where id=${q(emptyGroup)} and board_id=${q(board)} and title=${q(emptyName)} and accent_color='#00c875';`)==='1','R143B restored group identity');
   assert.equal(sql(`select count(*) from private.wm_r143_group_recovery_v2 where group_id=${q(emptyGroup)};`),'0');
   if(await d.isVisible())await d.locator('[data-ah-close]').click();
   await reloadBoard(p,board,srcGroups[0],withEmpty);
   evidence.recovery_steps.push({mode,original_identity_restored:true,recovery_record_removed:true,fresh_board_readback:true});
   check(true,'R143B '+mode+' persisted, genuine recovery UI row and original identity restored');
  }
  assert.deepEqual(evidence.restore_confirmations.map(x=>x.mode),['archive','trash']);
  evidence.r143b_group_lifecycle_browser_verified=true;

  stage('R143C populated group fixture and real private attachment');
  const archivedItem=randomUUID(),referenceItem=randomUUID(),populatedName='Saved V12 group';
  sql(`INSERT INTO public.work_board_items(id,board_id,group_id,title,position,created_by,updated_by,archived_at) VALUES(${q(archivedItem)},${q(destination)},${q(group)},'R143C originally archived',1,${q(owner.id)},${q(owner.id)},clock_timestamp()),(${q(referenceItem)},${q(destination)},${q(group)},'R143C extended reference',2,${q(owner.id)},${q(owner.id)},NULL); INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by) VALUES(${q(destination)},${q(referenceItem)},${q(dcol)},'R143C genuine extended reference',${q(owner.id)});`);
  const signedOwner=signedReads.get(p),signedViewer=signedReads.get(v);
  const path=destination+'/'+item+'/'+randomUUID()+'-r143c.txt',bytes=Buffer.from('R143C preserved real attachment\n','utf8');
  const uploaded=await signedOwner.storage('POST',path,bytes);assert.ok(uploaded.ok,'Synthetic local Storage upload failed HTTP '+uploaded.status);
  const fileId=await signedOwner.read('wm_register_board_item_file',{p_item_id:item,p_storage_path:path,p_file_name:'r143c.txt',p_mime_type:'text/plain',p_size_bytes:bytes.length});assert.match(fileId,uuid);
  const verifyBytes=async()=>{const res=await signedOwner.storage('GET',path);assert.ok(res.ok,'Synthetic private attachment no longer readable HTTP '+res.status);assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes,'Attachment bytes changed');};
  await verifyBytes();
  await reloadBoard(p,destination,dgroup,[dgroup,group]);await reloadBoard(v,destination,dgroup,[dgroup,group]);
  const snapshot=()=>sql(`SELECT md5(jsonb_build_object('group',(SELECT to_jsonb(x)-'updated_at' FROM public.work_board_groups x WHERE id=${q(group)}),'items',(SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM public.work_board_items x WHERE group_id=${q(group)}),'values',(SELECT jsonb_agg(to_jsonb(x) ORDER BY item_id,column_id) FROM public.work_board_item_values x WHERE item_id IN(SELECT id FROM public.work_board_items WHERE group_id=${q(group)})),'updates',(SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM public.work_board_item_updates x WHERE item_id IN(SELECT id FROM public.work_board_items WHERE group_id=${q(group)})),'subitems',(SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM private.wm_board_subitems_v1 x WHERE parent_id IN(SELECT id FROM public.work_board_items WHERE group_id=${q(group)})),'refs',(SELECT jsonb_agg(to_jsonb(x) ORDER BY item_id,column_id) FROM public.work_board_import_extended_refs x WHERE item_id IN(SELECT id FROM public.work_board_items WHERE group_id=${q(group)})),'files',(SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM public.work_board_item_files x WHERE item_id IN(SELECT id FROM public.work_board_items WHERE group_id=${q(group)})))::text);`);
  const frozen=snapshot();assert.match(frozen,/^[0-9a-f]{32}$/);
  const searchArgs={p_query:'R143C originally archived',p_limit:50};
  const searchHas=async signed=>(await signed.read('wm_search_workspace_content',searchArgs)).some(x=>x.item_id===archivedItem);
  assert.ok(await searchHas(signedOwner),'Owner initial global search missing archived item');
  assert.ok(await searchHas(signedViewer),'Viewer initial global search missing archived item');
  evidence.d1_global_search_steps=[];
  evidence.populated_group_steps=[];save();
  const viewerGroup=await openGroup(v,group);assert.equal(await viewerGroup.locator('[data-action="group-delete-empty"],[data-action="group-archive-empty"]').count(),0,'Viewer populated lifecycle actions must remain disabled');await v.keyboard.press('Escape');
  for(const mode of ['archive','trash']){
   stage('R143C '+mode+' populated group');const h=await openGroup(p,group);await h.locator('[data-action="group-'+(mode==='archive'?'archive':'delete')+'-empty"]').click();const submit=p.locator('#modal-form button[type="submit"]');await submit.waitFor({state:'visible'});
   await rpc(p,'wm_r143_group_lifecycle_v2',()=>submit.click(),'R143C populated '+mode+' mutation');
   await wait(()=>sql(`SELECT count(*) FROM private.wm_r143_group_recovery_v2 WHERE group_id=${q(group)} AND lifecycle=${q(mode)} AND item_count=3;`)==='1','R143C populated marker');
   assert.equal(snapshot(),frozen,'Populated child rows changed during lifecycle');
   await groupHeading(p,group).waitFor({state:'detached'});
   await reloadBoard(p,destination,dgroup,[dgroup]);await reloadBoard(v,destination,dgroup,[dgroup]);
   for(const signed of [signedOwner,signedViewer]){
    const page=await signed.read('wm_get_board_items_page',{p_board_id:destination,p_after_position:null,p_after_id:null,p_limit:200});assert.ok(!page.items.some(x=>[item,archivedItem,referenceItem].includes(x.id)));assert.ok(!page.counts.groups.some(x=>x.group_id===group));assert.ok(!page.values.some(x=>[item,archivedItem,referenceItem].includes(x.item_id)));
    const refs=await signed.read('wm_import_extended_refs_read',{p_board_id:destination});assert.ok(!refs.some(x=>x.item_id===referenceItem));
   }
   assert.equal(await searchHas(signedOwner),false,'Owner hidden group leaked through global search');
   assert.equal(await searchHas(signedViewer),false,'Viewer hidden group leaked through global search');
   const bounds={p_from:new Date(Date.now()-86400000).toISOString(),p_to:new Date(Date.now()+86400000).toISOString()};
   const groupHistoryArgs={p_workspace_id:w,p_tab:mode,...(mode==='archive'?bounds:{p_from:null,p_to:null})};
   const history=await signedOwner.read('wm_r143_group_history_v2',groupHistoryArgs);const rowData=history.find(x=>x.id===group);assert.ok(rowData?.can_restore);assert.equal(rowData.item_count,3);assert.equal(rowData.can_delete,false);
   const viewerHistory=await signedViewer.read('wm_r143_group_history_v2',groupHistoryArgs);assert.equal(viewerHistory.find(x=>x.id===group)?.can_restore,false);
   const denied=await signedViewer.raw('wm_r143_group_lifecycle_v2',{p_workspace_id:w,p_board_id:destination,p_group_id:group,p_expected_updated_at:rowData.updated_at,p_action:'restore',p_expected_item_count:null});assert.equal(denied.status,403);assert.equal(denied.code,'42501');
   const itemHistory=await signedOwner.read('wm_board_recovery_history',{p_tab:'archive',...bounds});assert.ok(!itemHistory.some(x=>x.id===archivedItem),'Archived child exposed as an independently restorable record');
   // A signed Storage API deletion attempt is safe against this disposable fixture.
   // Some Storage releases return 200 with an empty deletion result; byte readback
   // rather than status alone determines whether the object survived.
   const del=await signedOwner.storage('DELETE',path);await del.arrayBuffer();await verifyBytes();assert.equal(snapshot(),frozen);
   const d=await openHistory(p,mode);const row=d.locator('tr').filter({hasText:populatedName});await row.waitFor({state:'visible'});assert.ok((await row.innerText()).includes('Group'));
   if(mode==='trash'){await row.locator('[data-ah-actions]').click();assert.ok(await d.locator('[data-ah-delete]').isDisabled());}
   const restoreButton=mode==='archive'?row.locator('[data-ah-restore]'):d.locator('.mb-ah-row-menu [data-ah-restore]');
   await rpc(p,'wm_r143_group_lifecycle_v2',()=>acceptR143RestoreConfirmation(p,populatedName,()=>restoreButton.click()),'R143C populated '+mode+' restore');
   await wait(()=>sql(`SELECT count(*) FROM private.wm_r143_group_recovery_v2 WHERE group_id=${q(group)};`)==='0','R143C populated restoration');
   assert.equal(snapshot(),frozen,'Populated group data changed after restore');await verifyBytes();
   if(await d.isVisible())await d.locator('[data-ah-close]').click();await reloadBoard(p,destination,dgroup,[dgroup,group]);await reloadBoard(v,destination,dgroup,[dgroup,group]);
   const restored=await signedOwner.read('wm_get_board_items_page',{p_board_id:destination,p_after_position:null,p_after_id:null,p_limit:200});assert.ok(restored.items.some(x=>x.id===item&&!x.archived_at));assert.ok(restored.items.some(x=>x.id===archivedItem&&x.archived_at));assert.ok(restored.items.some(x=>x.id===referenceItem&&!x.archived_at));
   const restoredRefs=await signedOwner.read('wm_import_extended_refs_read',{p_board_id:destination});assert.ok(restoredRefs.some(x=>x.item_id===referenceItem&&x.value==='R143C genuine extended reference'));
   assert.ok(await searchHas(signedOwner),'Restored group missing from owner global search');
   assert.ok(await searchHas(signedViewer),'Restored group missing from viewer global search');
   evidence.d1_global_search_steps.push({mode,hidden_owner:true,hidden_viewer:true,restored_owner:true,restored_viewer:true});
   evidence.populated_group_steps.push({mode,original_group_and_child_rows_preserved:true,archived_item_state_preserved:true,active_reads_filtered:true,viewer_restore_denied:true,history_record_visible:true,attachment_bytes_preserved:true,attachment_delete_http_status:del.status,original_identity_restored:true});save();
   check(true,'R143C populated '+mode+' and restore preserve all child rows and real attachment bytes');
  }
  evidence.r143c_populated_group_lifecycle_verified=true;



  stage('R143D1 native FuelTrack receipt storage compatibility');
  const ftBoard='7af78b3f-67bf-4600-9aa1-9006d19d486e',ftGroup=randomUUID(),ftItem=randomUUID(),ftRequest=randomUUID();
  // Only the disposable stack may contain these synthetic module assignments and records.
  sql(`BEGIN;
    INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by)
    VALUES(${q(ftBoard)},${q(w)},'FuelTrack+ v3','[APSYNTRA:MODULE:fueltrack:v1] D1 disposable test',${q(owner.id)},${q(owner.id)}) ON CONFLICT(id) DO NOTHING;
    DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.work_boards WHERE id=${q(ftBoard)} AND workspace_id=${q(w)} AND name='FuelTrack+ v3' AND description LIKE '[APSYNTRA:MODULE:fueltrack:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL) THEN RAISE EXCEPTION 'Canonical FuelTrack fixture identity differs'; END IF; END $$;
    INSERT INTO public.module_role_assignments(user_id,module_id,role,enabled,assigned_by) VALUES(${q(owner.id)},'fueltrack-plus','Admin',true,${q(owner.id)}) ON CONFLICT(user_id,module_id) DO UPDATE SET role=excluded.role,enabled=true;
    DELETE FROM public.work_board_members WHERE board_id=${q(ftBoard)} AND user_id IN(${q(owner.id)},${q(viewer.id)});
    INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) VALUES(${q(ftGroup)},${q(ftBoard)},'D1 synthetic receipt group',0,'#5b7cfa');
    INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(${q(ftItem)},${q(ftBoard)},${q(ftGroup)},'D1 synthetic receipt record',${q(owner.id)},${q(owner.id)});
    INSERT INTO public.fueltrack_v3_requests(id,workspace_id,board_id,board_item_id,requested_by,client_key,kind,details,state) VALUES(${q(ftRequest)},${q(w)},${q(ftBoard)},${q(ftItem)},${q(owner.id)},${q(randomUUID())},'vehicle','{}'::jsonb,'refueling_done');
    COMMIT;`);
  const ftPath=ftBoard+'/'+ftItem+'/'+randomUUID()+'.png';
  const ftBytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/R1sAAAAASUVORK5CYII=','base64');
  const nativeArgs={p_name:ftPath,p_metadata:{mimetype:'image/png',size:ftBytes.length}};
  assert.equal(await signedOwner.read('work_board_access',{p_board_id:ftBoard,p_required:'view'}),false,'Native-only test requires no generic board access');
  assert.equal(await signedOwner.read('fueltrack_v3_receipt_storage_upload_allowed',nativeArgs),true,'Native receipt authorization fixture unavailable');
  assert.equal(await signedViewer.read('fueltrack_v3_receipt_storage_upload_allowed',nativeArgs),false,'Unassigned viewer gained native receipt upload permission');
  const deniedFt=await signedViewer.storage('POST',ftPath,ftBytes,'image/png');await deniedFt.arrayBuffer();assert.equal(deniedFt.ok,false,'Unassigned viewer uploaded a native receipt');
  assert.equal(sql(`SELECT count(*) FROM storage.objects WHERE bucket_id='work-board-files' AND name=${q(ftPath)};`),'0');
  const uploadedFt=await signedOwner.storage('POST',ftPath,ftBytes,'image/png');await uploadedFt.arrayBuffer();assert.ok(uploadedFt.ok,'Native-only receipt upload failed HTTP '+uploadedFt.status);
  assert.equal(sql(`SELECT count(*) FROM storage.objects WHERE bucket_id='work-board-files' AND name=${q(ftPath)};`),'1');
  const countFt=()=>Number(sql(`SELECT count(*) FROM storage.objects WHERE bucket_id='work-board-files' AND name=${q(ftPath)};`));
  const objectIdentity=()=>sql(`SELECT id::text FROM storage.objects WHERE bucket_id='work-board-files' AND name=${q(ftPath)};`);
  const policySnapshot=()=>json(`SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY policyname),'[]'::jsonb) FROM pg_policies p WHERE schemaname='storage' AND tablename='objects';`);
  const guardName='wm_r143c_storage_delete_guard';
  const beforePolicies=policySnapshot();
  const guard=beforePolicies.find(x=>x.policyname===guardName);
  assert.ok(guard,'Expected D1 DELETE guard is missing');
  assert.equal(guard.cmd,'DELETE');assert.equal(guard.permissive,'RESTRICTIVE');assert.deepEqual(guard.roles,['authenticated']);assert.equal(guard.with_check,null);
  assert.match(guard.qual,/^\(?(?:public\.)?wm_r143c_storage_writable_v1\(bucket_id, name\)\)?$/);
  assert.equal(sql("SELECT md5(replace(prosrc,E'\\r\\n',E'\\n')) FROM pg_proc WHERE oid='public.wm_r143c_storage_writable_v1(text,text)'::regprocedure;"),'00b6695697c7a1a6547155d86f25b333','D1 Storage guard fingerprint changed');
  assert.equal(await signedOwner.read('wm_r143c_storage_writable_v1',{p_bucket:'work-board-files',p_name:ftPath}),true,'Native guard must be neutral');
  assert.ok(beforePolicies.some(x=>x.policyname==='fueltrack_v3_receipt_orphan_cleanup'&&x.cmd==='DELETE'&&x.permissive==='PERMISSIVE'));
  assert.ok(beforePolicies.some(x=>x.policyname==='fueltrack_v3_receipt_read'&&x.cmd==='SELECT'&&x.permissive==='PERMISSIVE'));
  // The native SELECT policy only permits registered receipts. Record actual orphan visibility.
  const orphanRead=await signedOwner.storage('GET',ftPath);await orphanRead.arrayBuffer();assert.equal(orphanRead.ok,false,'Unregistered receipt unexpectedly readable by native-only actor');
  const uploadIfMissing=async()=>{
   if(countFt()===0){const reupload=await signedOwner.storage('POST',ftPath,ftBytes,'image/png');await reupload.arrayBuffer();assert.ok(reupload.ok,'Native receipt reupload failed HTTP '+reupload.status);}
   assert.equal(countFt(),1,'Expected one unregistered synthetic receipt');
  };
  const attempt=async phase=>{
   assert.equal(countFt(),1,'Missing positive orphan fixture');
   const id=objectIdentity();assert.match(id,uuid);
   const del=await signedOwner.storage('DELETE',ftPath);await del.arrayBuffer();
   const remaining=countFt();assert.ok([0,1].includes(remaining));
   if(remaining===1)assert.equal(objectIdentity(),id,'Retained receipt identity changed');
   const observation={status:del.status,remaining};
   evidence.d1_orphan_comparison??={};evidence.d1_orphan_comparison[phase]=observation;save();
   return observation;
  };
  stage('R143D1B disposable native DELETE parity control');
  // Only the exact disposable container and loopback gateway are allowed above.
  // Temporarily remove ONLY the added restrictive DELETE policy to observe the
  // pre-R143C DELETE policy set. INSERT/UPDATE and existing native policies stay in force.
  // No production connection or credential is used; restore in finally before continuing.
  const parity=await compareNativeOrphanCleanup({
   withoutGuard:()=>sql('BEGIN; SET LOCAL lock_timeout=\'3s\'; DROP POLICY wm_r143c_storage_delete_guard ON storage.objects; COMMIT;'),
   restoreGuard:()=>sql('BEGIN; SET LOCAL lock_timeout=\'3s\'; CREATE POLICY wm_r143c_storage_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING (public.wm_r143c_storage_writable_v1(bucket_id,name)); COMMIT;'),
   attempt:async phase=>{
    if(phase==='baseline')assert.deepEqual(policySnapshot(),beforePolicies.filter(x=>x.policyname!==guardName),'Unexpected baseline policy changes');
    else assert.deepEqual(policySnapshot(),beforePolicies,'Guarded policy catalog differs');
    return attempt(phase);
   },ensureObject:uploadIfMissing,verifyPolicies:()=>assert.deepEqual(policySnapshot(),beforePolicies,'Original Storage policy catalog was not restored')
  });
  evidence.d1_orphan_comparison=parity;save();
  stage('R143D1B native signed registration and registered receipt protection');
  // Real signed registration RPC, not direct SQL insertion of the receipt.
  const registerArgs={p_board_id:ftBoard,p_request_id:ftRequest,p_storage_path:ftPath,p_file_name:'d1-receipt.png',p_mime_type:'image/png',p_size_bytes:ftBytes.length};
  const registered=await signedOwner.read('fueltrack_v3_attach_receipt',registerArgs);
  assert.equal(registered.status,'VERIFIED_RECEIPT');assert.equal(registered.requestId,ftRequest);assert.equal(registered.boardItemId,ftItem);assert.equal(registered.storagePath,ftPath);assert.match(registered.fileId,uuid);
  const again=await signedOwner.read('fueltrack_v3_attach_receipt',registerArgs);assert.equal(again.idempotent,true);assert.equal(again.fileId,registered.fileId);
  assert.equal(sql(`SELECT count(*) FROM public.fueltrack_v3_receipts r JOIN public.work_board_item_files f ON f.id=r.file_id WHERE r.request_id=${q(ftRequest)} AND r.storage_path=${q(ftPath)} AND f.storage_path=r.storage_path AND r.uploader_id=${q(owner.id)};`),'1','Native receipt registration not persisted');
  const readBytes=async()=>{const nativeRead=await signedOwner.storage('GET',ftPath);assert.ok(nativeRead.ok,'Native-only registered receipt read failed HTTP '+nativeRead.status);assert.deepEqual(Buffer.from(await nativeRead.arrayBuffer()),ftBytes);};
  await readBytes();
  const deniedRead=await signedViewer.storage('GET',ftPath);await deniedRead.arrayBuffer();assert.equal(deniedRead.ok,false,'Unassigned viewer read a registered receipt');
  assert.equal(await signedOwner.read('fueltrack_v3_receipt_storage_upload_allowed',nativeArgs),false,'Registered receipt incorrectly remains eligible for orphan cleanup');
  const registeredId=objectIdentity();
  const registeredDelete=await signedOwner.storage('DELETE',ftPath);await registeredDelete.arrayBuffer();
  assert.equal(countFt(),1,'Registered receipt deleted');assert.equal(objectIdentity(),registeredId);await readBytes();
  const viewerDelete=await signedViewer.storage('DELETE',ftPath);await viewerDelete.arrayBuffer();assert.equal(countFt(),1,'Unassigned viewer deleted registered receipt');assert.equal(objectIdentity(),registeredId);await readBytes();
  assert.deepEqual(policySnapshot(),beforePolicies,'Storage policies changed during native qualification');
  evidence.d1_native_receipt_api={native_only_actor:true,upload_allowed:true,viewer_upload_denied:true,orphan_cleanup_parity_verified:true,orphan_read_denied:true,registered_receipt_bytes_verified:true,viewer_read_denied:true,signed_registration_verified:true,idempotent_registration_verified:true,registered_delete_denied:true,viewer_delete_denied:true,storage_policies_restored:true,baseline_orphan_remaining:parity.baseline.remaining,guarded_orphan_remaining:parity.guarded.remaining,baseline_orphan_http_status:parity.baseline.status,guarded_orphan_http_status:parity.guarded.status};
  check(true,'R143D1B native-only receipt upload, baseline DELETE parity, signed registration and protected binary read');save();

  stage('compiled distribution and diagnostic closeout');
  await Promise.race([Promise.allSettled(pendingDenials),sleep(5000)]);
  evidence.denial_summary={total:evidence.denials.length,body_read:evidence.denials.filter(x=>x.body_read).length,unclassified:evidence.denials.filter(x=>!x.body_read||!['native-assignment-denied','native-role-unavailable','workspace-membership-required'].includes(x.reason)).length};
  assert.ok(!evidence.diagnostics_dropped,'Diagnostic evidence truncated');
  evidence.compiled_local_distribution_verified=true;
  assert.equal(ledger(),initialLedger);evidence.ledger_unchanged=true;evidence.live_backend_browser_acceptance_verified=true;evidence.status='PASS';stage('completed');save();console.log('R143D1B_SIGNED_BROWSER_PASS');
 }catch(e){evidence.status='FAIL';// avoid storing URLs with secrets or raw Auth payloads
  if(initialLedger){try{evidence.ledger_unchanged=ledger()===initialLedger;}catch{evidence.ledger_unchanged=null;}}
  if(loginPage){try{evidence.login_ui=await loginPage.evaluate(()=>({formPresent:!!document.querySelector('#login-form'),formValid:document.querySelector('#login-form')?.checkValidity()??null,submitDisabled:document.querySelector('#login-submit')?.disabled??null,errorVisible:!!document.querySelector('.login-error')}));}catch{}}
  if(loginPage){try{evidence.board_ui=await loginPage.evaluate(()=>({routeKind:location.hash.startsWith('#/boards/')?'board':location.hash==='#/boards'?'boards':location.hash==='#/overview'?'overview':'other',groupHeadingCount:document.querySelectorAll('.group-heading[data-group-id]').length,boardErrorVisible:!!document.querySelector('.aps-board-loading-error'),alertCount:document.querySelectorAll('[role=alert]').length}));}catch{}}
  const frame=String(e.stack||'').match(/r143d1b-signed-browser\.mjs:(\d+):(\d+)/);if(frame)evidence.error_source={file:'scripts/r143d1b-signed-browser.mjs',line:Number(frame[1]),column:Number(frame[2])};
  evidence.error=String(e.message||e).replace(/(?:sb_secret_|sb_publishable_)[\w-]+/g,'[redacted]').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g,'[redacted]');save();throw Error(evidence.error);
 }finally{await viewerContext?.close().catch(()=>{});await ownerContext?.close().catch(()=>{});await browser?.close().catch(()=>{});await vite?.close().catch(()=>{});if(distDir)rmSync(distDir,{recursive:true,force:true});}
}
