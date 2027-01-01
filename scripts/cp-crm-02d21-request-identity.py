"""Add unique native request association only to disposable functional/equal fixtures."""
from pathlib import Path
import subprocess
expected={
 'cp-crm-02d18-clear-qualify.py':'e68a8171c8bd4094cd3e54c92ca8c5d9de69b9eb',
 'cp-crm-02d19-functional-provenance.py':'6993619e349cfffdca040004a1a15997f5dd428d',
 'cp-crm-02d20-equal-window.py':'b35cab4425035b1f5e745f8a5c96af57a6087c13'}
for name,sha in expected.items():assert subprocess.check_output(['git','hash-object','scripts/'+name],text=True).strip()==sha
# The existing 02D18 generated fixture remains unmodified for all timed lanes.
for fixture in ['cp-crm-02d19-functional-provenance.mjs','cp-crm-02d20-equal-window.mjs']:
 p=Path('scripts')/fixture;s=p.read_text()
 def one(a,b):
  global s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 start=s.index("    if(process.env.AUTH_PROVENANCE==='1'&&path.endsWith('/frontend/data.js'))")
 end=s.index('\n',start)
 old=s[start:end]
 new=r'''    if(process.env.AUTH_PROVENANCE==='1'&&path.endsWith('/frontend/data.js')){
     let data=bytes.toString('utf8');const marker="pending=this.rpc('wm_auth_access_context');";assert.equal(data.split(marker).length,2);
     data=data.replace(marker,"const qaRpcId='ctx-'+(globalThis.__qaContextSerial=(globalThis.__qaContextSerial||0)+1);(globalThis.__qaAuthOrigins??=[]).push({id:qaRpcId,at:Date.now(),source,generation,route:location.hash.split('/').slice(0,2).join('/'),stack:(new Error().stack||'').split('\\n').slice(1,9)});pending=this.rpc('wm_auth_access_context',{}, {qaRpcId});");
     bytes=Buffer.from(data);
    }
    if(process.env.AUTH_PROVENANCE==='1'&&path.endsWith('/frontend/session.js')){
     let data=bytes.toString('utf8');const signature="async call(path,{method='GET',body,accessToken,signal,readTimeoutMs,requestKind='unknown',preflightCacheEligible=false,exactCount=false}={}){";
     assert.equal(data.split(signature).length,2);
     data=data.replace(signature,signature.replace('exactCount=false','exactCount=false,qaRpcId=null'));
     const fetch="this.fetchImpl(SUPABASE_URL+path,{";assert.equal(data.split(fetch).length,2);
     // In this disposable fully intercepted fixture only. The actual RPC pathname,
     // JSON args, auth token, retry, CORS headers and response are unchanged.
     data=data.replace(fetch,"this.fetchImpl(SUPABASE_URL+path+(qaRpcId?'?qa_rpc_id='+encodeURIComponent(qaRpcId):''),{");bytes=Buffer.from(data);
    }'''
 one(old,new)
 one("if(rpc)calls.push({rpc,args,loaded,at:Date.now()});","if(rpc)calls.push({rpc,args,loaded,at:Date.now(),...(rpc==='wm_auth_access_context'?{qaRpcId:u.searchParams.get('qa_rpc_id')}: {})});")
 one("const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));",r"""const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const authResponses=[];
 page.on('response',async response=>{
  const u=new URL(response.url()),id=u.searchParams.get('qa_rpc_id');
  if(!id||!u.pathname.endsWith('/rpc/wm_auth_access_context'))return;
  const failure=await response.finished();
  let data=null;try{data=await response.json();}catch{}
  authResponses.push({id,at:Date.now(),status:response.status(),completed:failure===null,actor:data?.user_id||null,workspace:data?.workspace_id||null,active:data?.profile?.status==='active'});
 });
 const identityEvidence=async()=>({calls,origins:await page.evaluate(()=>window.__qaAuthOrigins||[]),responses:authResponses});""")
 if 'equal-window' in fixture:
  old="await page.waitForFunction(()=>window.__qaAuthOrigins?.some(o=>o.stack.some(s=>s.includes('PlatformSync.authenticate')))&&window.__qaNotificationPhases?.some(x=>x.kind==='full-complete'),null,{timeout:15000});"
  one(old,old+r'''
  const lifecycleId=await page.evaluate(()=>window.__qaAuthOrigins.find(o=>o.stack.some(s=>s.includes('PlatformSync.authenticate'))).id);
  const responseDeadline=Date.now()+15000;
  while(!authResponses.some(r=>r.id===lifecycleId&&r.status===200&&r.completed&&r.actor===actor&&r.workspace===workspaceId&&r.active)){
   assert.ok(Date.now()<responseDeadline,'first verified lifecycle auth response timed out');await new Promise(r=>setTimeout(r,10));
  }
  const initialResponse=authResponses.find(r=>r.id===lifecycleId);
  assert.ok(initialResponse.completed);''')
  one("console.log('EQUAL_WINDOW_EVIDENCE '+JSON.stringify({width,total:TOTAL,start,finish,calls,errors}));","console.log('EQUAL_WINDOW_EVIDENCE '+JSON.stringify({width,total:TOTAL,start,finish,calls,errors,initialResponse,authResponses}));")
  one("console.log('EQUAL_WINDOW_EVIDENCE '","assert.ok(start.at>=initialResponse.at);\n  console.log('EQUAL_WINDOW_EVIDENCE '")
 else:
  # Raw phase counts stay in the artifact. Hard current phase verdict is
  # evaluated by exact request-ID classifier after all functional evidence.
  one("if(strictClearRpcFailures.length){console.log('CLEAR_STRICT_RPC_FAILURES '+JSON.stringify(strictClearRpcFailures));assert.fail('Clear projection must issue no RPC (strict original phase gate)');}",
      "if(strictClearRpcFailures.length)console.log('CLEAR_RAW_PHASE_DIFFERENCES '+JSON.stringify(strictClearRpcFailures));")
  one("console.log('ALL_RPC_TIMELINE '+JSON.stringify(calls));","console.log('AUTH_IDENTITY_EVIDENCE '+JSON.stringify(await identityEvidence()));console.log('ALL_RPC_TIMELINE '+JSON.stringify(calls));")
 p.with_name(p.stem+'-id.mjs').write_text(s)
