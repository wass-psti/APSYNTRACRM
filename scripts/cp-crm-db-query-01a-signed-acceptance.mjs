/** Genuine signed pair-projection acceptance, called only by the disposable
 * TimeTracker replay harness. It never connects to a deployed project. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {randomUUID} from 'node:crypto';

export const pairRpc='timetracker_native_state_pair_v1';
const legacyRpc='list_module_state';
const pairKeys=new Set(['timetracker.attendance.v1','timetracker.ot.v1']);
const consumed=rows=>rows.filter(row=>row?.scope==='shared'&&pairKeys.has(row.state_key));
const stateSql='sql/candidates/cp-crm-db-query-01a.sql';
function assertLoopback(api){
 assert.equal(process.env.GITHUB_ACTIONS,'true','Use an isolated GitHub Actions runner');
 assert.ok(['127.0.0.1','localhost'].includes(new URL(api).hostname),'Use loopback Supabase services only');
}
const verb=(name)=>'/rest/v1/rpc/'+name;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const rowsText=(page,selector)=>page.locator(selector).allTextContents();
const normal=text=>String(text??'').replace(/\s+/g,' ').trim();
async function csv(page,button,filename){
 await button.waitFor({state:'visible'});
 // Playwright click waits for the signed view to enable the export control.
 const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
 assert.equal(download.suggestedFilename(),filename);
 const bytes=await readFile(await download.path());
 assert.ok(bytes.length>60,'Signed CSV must contain actual fixture rows');
 return bytes;
}
async function signedBrowserWorkflows({signed,coldOpen,home,attendanceId,otId}){
 const {page}=signed;
 const requests=[];
 const record=request=>{
  const pathname=new URL(request.url()).pathname;
  if([verb(pairRpc),verb(legacyRpc)].includes(pathname))
   requests.push(pathname.split('/').at(-1));
 };
 page.on('request',record);
 try{
  const result={};
  const log='.tt-application[data-tt-view="log"]';
  await coldOpen(page,home+'/view/log');
  await page.locator(log+' [data-record-id="'+attendanceId+'"]').first().waitFor();
  const logRows=await rowsText(page,log+' .tt-log-table tbody tr');
  assert.ok(logRows.length,'Attendance Log must render real signed rows');
  result.log={rows:logRows.map(normal),count:normal(await page.locator(log+' .tt-log-results-count').textContent()),
   csv:await csv(page,page.locator(log+' [data-action="tt-log-export"]').first(),'timetracker-authorized-filtered-log.csv')};
  const report='.tt-application[data-tt-view="reports"]';
  await coldOpen(page,home+'/view/reports');
  await page.locator(report+' .ttr-report-records tbody tr').filter({hasText:'TimeTracker QA employee'}).first().waitFor();
  await page.locator(report).getByText('Loading approved leave…',{exact:false}).waitFor({state:'hidden'});
  const reportRows=await rowsText(page,report+' .ttr-report-records tbody tr');
  assert.ok(reportRows.length,'Reports must render signed attendance records');
  result.reports={rows:reportRows.map(normal),
   totals:normal(await page.locator(report+' .ttr-metrics').textContent()),
   csv:await csv(page,page.locator(report+' [data-action="tt-export"]').first(),'timetracker-authorized-reports.csv')};
  await coldOpen(page,home+'/overtime/'+otId);
  const ot=page.locator('.tt-ot-request[data-request-id="'+otId+'"]');
  await ot.locator('.tt-ot-detail').waitFor();
  result.overtime=normal(await ot.textContent());
  assert.ok(result.overtime.includes('Disposable TimeTracker native route acceptance'));
  assert.deepEqual(await page.evaluate(()=>globalThis.timeTrackerLegacyCalls),[]);
  return {result,requests};
 } finally {page.off('request',record);}
}

/** Compare actual signed legacy fallback Log/Reports/OT and exports with the
 * candidate endpoint on the same unchanged fixture. If the replay already
 * contains the eventual migration, explicitly simulate only its absence;
 * all actual data remains obtained by genuine signed RPCs. */
export async function certifyTimeTrackerStatePairBrowser({db,api,signed,coldOpen,home,attendanceId,otId,boardId}){
 assertLoopback(api);
 const baselineDef=async()=>{
  const {rows}=await db.query("select pg_get_functiondef(oid) as definition,proacl::text as acl from pg_proc where oid='public.list_module_state(text)'::regprocedure");
  assert.equal(rows.length,1);return rows[0];
 };
 const original=await baselineDef();
 const installed=(await db.query("select to_regprocedure('public.timetracker_native_state_pair_v1(uuid)') is not null as installed")).rows[0].installed;
 const routePattern='**/rest/v1/rpc/'+pairRpc;
 const missingHandler=route=>route.fulfill({status:404,contentType:'application/json',
  body:JSON.stringify({code:'PGRST202',message:'Could not find the function '+pairRpc+' in the schema cache'})});
 if(!installed){
  const absent=await signed.context.request.post(api+verb(pairRpc),{headers:signed.headers,data:{p_board_id:boardId}});
  assert.equal(absent.status(),404,'Expected genuine pre-migration PostgREST missing endpoint');
  assert.equal((await absent.json()).code,'PGRST202');
 }else{
  await signed.context.route(routePattern,missingHandler);
 }
 let before;
 try{before=await signedBrowserWorkflows({signed,coldOpen,home,attendanceId,otId});}
 finally{if(installed)await signed.context.unroute(routePattern,missingHandler);}
 assert.ok(before.requests.filter(n=>n===legacyRpc).length>=3,'All legacy fallback views must read signed state');
 await db.query(await readFile(stateSql,'utf8'));
 let ready=false;
 for(let attempt=0;attempt<12;attempt++){
  const response=await signed.context.request.post(api+verb(pairRpc),{headers:signed.headers,data:{p_board_id:boardId}});
  const body=await response.json();
  if(response.status()===200){assert.ok(Array.isArray(body));ready=true;break;}
  assert.equal(body?.code,'PGRST202','Unexpected candidate denial or failure; no schema retry');
  await pause(250);
 }
 assert.ok(ready,'PostgREST did not publish the new disposable RPC');
 assert.deepEqual(await baselineDef(),original,'Existing full-state function or grants changed');
 const full=await signed.context.request.post(api+verb(legacyRpc),{headers:signed.headers,data:{p_module_id:'time-tracker'}});
 const narrow=await signed.context.request.post(api+verb(pairRpc),{headers:signed.headers,data:{p_board_id:boardId}});
 assert.equal(full.status(),200);assert.equal(narrow.status(),200);
 assert.deepEqual(await narrow.json(),consumed(await full.json()));
 const after=await signedBrowserWorkflows({signed,coldOpen,home,attendanceId,otId});
 assert.deepEqual(after.result,before.result,'Signed Log/Reports/OT or CSV bytes changed');
 assert.equal(after.requests.filter(n=>n===legacyRpc).length,0,'Deployed pair must never fall back');
 assert.equal(after.requests.filter(n=>n===pairRpc).length,before.requests.filter(n=>n===legacyRpc).length,
  'Candidate must use the same number of successful state reads');
 console.log('STATE_PAIR_SIGNED_BROWSER_PASS Log, Reports totals/rows, byte-identical CSV, OT and no extra state calls');
}

function signedTransport(api,anon){
 async function reply(token,name,args){
  // No retries: benchmark each actual request once; never hide failed authorization.
  const response=await fetch(api+verb(name),{method:'POST',
   headers:{apikey:anon,...(token?{authorization:'Bearer '+token}:{}),'content-type':'application/json'},
   body:JSON.stringify(args)});
  const raw=await response.text();
  return {status:response.status,body:JSON.parse(raw),bytes:Buffer.byteLength(raw)};
 }
 async function rpc(token,name,args){
  const result=await reply(token,name,args);
  assert.equal(result.status,200,name+' signed request failed with '+(result.body?.code||result.status));
  return result.body;
 }
 async function login(user,workspaceId){
  const response=await fetch(api+'/auth/v1/token?grant_type=password',{
   method:'POST',headers:{apikey:anon,'content-type':'application/json'},
   body:JSON.stringify({email:user.email,password:user.password})});
  assert.equal(response.status,200,'Real GoTrue password grant failed');
  const session=await response.json();
  assert.equal(session.user.id,user.id);
  const token=session.access_token;
  const verified=await fetch(api+'/auth/v1/user',{headers:{apikey:anon,authorization:'Bearer '+token}});
  assert.equal(verified.status,200);assert.equal((await verified.json()).id,user.id);
  const prior=await rpc(token,'wm_auth_access_context',{});
  if(prior.workspace_id!==workspaceId)await rpc(token,'wm_ws01_select',{
   p_workspace_id:workspaceId,p_expected_workspace_id:prior.workspace_id});
  const current=await rpc(token,'wm_auth_access_context',{});
  assert.equal(current.user_id,user.id);assert.equal(current.workspace_id,workspaceId);
  return {token,user,priorWorkspace:prior.workspace_id};
 }
 return {reply,rpc,login};
}

function stateRows(count,actors){
 const stamp='2026-01-01T00:00:00Z';
 const ids=actors.map(a=>a.user.id);
 const owner=i=>'cloud:'+ids[i%ids.length];
 const attendance={version:1,selection:{location:'',department:''},records:Array.from({length:count},(_,i)=>({
  id:randomUUID(),ownerId:owner(i),ownerName:'Fixture employee '+(i%ids.length),
  clockIn:{timestamp:stamp,location:'Office-Base Duty',department:'Information Technology',workNote:'Synthetic note '+i,
   geo:{status:'captured',latitude:1,longitude:2}},
  clockOut:{timestamp:'2026-01-01T08:00:00Z',status:'On time',geo:{latitude:1,longitude:2}},
 }))};
 const overtime={requests:Array.from({length:Math.ceil(count*.3)},(_,i)=>({
  id:randomUUID(),ownerId:owner(i),date:'2026-01-01',durationMinutes:60,status:'Approved',task:'Fixture task'
 }))};
 const audit=Array.from({length:Math.ceil(count*.5)},(_,i)=>({actorId:owner(i),status:'Fixture',geo:{latitude:1,longitude:2},at:stamp}));
 return {
  'timetracker.attendance.v1':attendance,'timetracker.attendance.v1.backup':attendance,
  'timetracker.ot.v1':overtime,'timetracker.ot.v1.backup':overtime,
  'timetracker.audit.v1':audit,'timetracker.audit.v1.backup':audit,
  'timetracker.ot.activity.v1':audit,
  'timetracker.auto-gps-cache.v1':{latitude:1,longitude:2,accuracy:3,location:'Fixture'},
 };
}
const p95=times=>times.slice().sort((a,b)=>a-b)[Math.ceil(times.length*.95)-1];
const median=times=>{const x=times.slice().sort((a,b)=>a-b),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i-1]+x[i])/2;};
async function captureTiming(reply,token,name,args){
 const start=performance.now(),result=await reply(token,name,args),elapsed=performance.now()-start;
 assert.equal(result.status,200,name+' failed on disposable signed performance workload');
 return {...result,elapsed};
}

/** Full signed authorization and six paired timings for each representative
 * role. Called after browser workflows because it scales synthetic attendance
 * to 600/3,000 rows inside the disposable stack only. */
export async function certifyTimeTrackerStatePairSignedQueries({db,api,anon,workspaceId,boardId,foreignBoardId,actor,applicationRole}){
 assertLoopback(api);
 const {rpc,reply,login}=signedTransport(api,anon);
 const roles=['Employee','HR','Supervisor','System Admin','IT Administrator','Finance','OJT'];
 const actors=[];
 for(const role of roles){
  const user=await actor('state-pair-'+role.toLowerCase().replace(/[^a-z]+/g,'-'));
  await applicationRole(user,role);
  const membership=await db.query('select exists(select 1 from public.work_board_members where board_id=$1 and user_id=$2) as invited',[boardId,user.id]);
  assert.equal(membership.rows[0].invited,false,'Native fixture must not have a legacy Board invitation');
  const signed=await login(user,workspaceId);
  const native=await rpc(signed.token,'native_application_board_context',{p_module_id:'time-tracker'});
  assert.equal(native.role,role,'Unexpected fixture TimeTracker role');
  actors.push({...signed,role});
 }
 const unauthUser=await actor('state-pair-denied');
 const unauthorized=await login(unauthUser,workspaceId);
 const args={p_board_id:boardId};
 const legacyArgs={p_module_id:'time-tracker'};
 async function denied(token,request=args){
  const result=await reply(token,pairRpc,request);
  assert.ok([401,403].includes(result.status),'Unauthorized pair read must be denied: '+result.status);
 }
 await denied(undefined);
 await denied(unauthorized.token);
 await denied(actors[0].token,{p_board_id:foreignBoardId});
 const fingerprint=async()=>{
  const {rows}=await db.query("select md5(coalesce(string_agg(to_jsonb(e)::text,'' order by e.state_key,e.scope,e.owner_key),'')) as checksum from public.module_state_entries e where e.workspace_id=$1 and e.module_id='time-tracker'",[workspaceId]);
  return rows[0].checksum;
 };
 const writeState=async(key,value)=>db.query(
  "insert into public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by) values($1,'time-tracker',$2,'shared','*',$3,1,$4) on conflict (workspace_id,module_id,state_key,scope,owner_key) do update set value=excluded.value, revision=module_state_entries.revision+1,updated_by=excluded.updated_by",
  [workspaceId,key,JSON.stringify(value),actors[0].user.id]);
 for(const scale of [600,3000]){
  const fixtures=stateRows(scale,actors);
  for(const [key,value] of Object.entries(fixtures))await writeState(key,value);
  const before=await fingerprint();
  const roleCounts={};
  for(const signed of actors){
   const baseline=await rpc(signed.token,legacyRpc,legacyArgs);
   const pair=await rpc(signed.token,pairRpc,args);
   assert.deepEqual(pair,consumed(baseline),'Exact signed state parity for '+signed.role);
   assert.ok(pair.every(row=>row.scope==='shared'&&pairKeys.has(row.state_key)));
   const attendance=JSON.parse(pair.find(row=>row.state_key==='timetracker.attendance.v1').value);
   if(['Employee','OJT'].includes(signed.role)){
    assert.ok(attendance.records.length>0);
    assert.ok(attendance.records.every(row=>row.ownerId==='cloud:'+signed.user.id&&
     !('geo' in row.clockIn)&&!('geo' in row.clockOut)));
   }else if(signed.role==='Supervisor'){
    assert.ok(attendance.records.some(row=>'geo' in row.clockIn));
   }
   roleCounts[signed.role]=attendance.records.length;
  }
  const measured=actors.filter(signed=>['Employee','HR','Supervisor','System Admin'].includes(signed.role));
  const samples=[];
  for(let pair=0;pair<6;pair++){
   for(const signed of measured){
    const runs={};
    for(const mode of pair%2?['candidate','baseline']:['baseline','candidate']){
     const result=await captureTiming(reply,signed.token,mode==='candidate'?pairRpc:legacyRpc,
      mode==='candidate'?args:legacyArgs);
     runs[mode]=mode==='candidate'?result.body:consumed(result.body);
     samples.push({role:signed.role,mode,elapsed:result.elapsed,bytes:result.bytes});
    }
    assert.deepEqual(runs.candidate,runs.baseline,'Paired genuine signed result mismatch');
   }
  }
  const baseline=samples.filter(x=>x.mode==='baseline'),candidate=samples.filter(x=>x.mode==='candidate');
  const baseP95=p95(baseline.map(x=>x.elapsed)),candidateP95=p95(candidate.map(x=>x.elapsed));
  const improvement=1-candidateP95/baseP95;
  assert.equal(await fingerprint(),before,'Signed state reads modified application state');
  console.log(JSON.stringify({kind:'state-pair-signed-performance',scale,roleCounts,pairs:baseline.length,
   baseP95,candidateP95,improvement,baseMedian:median(baseline.map(x=>x.elapsed)),
   candidateMedian:median(candidate.map(x=>x.elapsed)),baseMedianBytes:median(baseline.map(x=>x.bytes)),
   candidateMedianBytes:median(candidate.map(x=>x.bytes))}));
  assert.ok(improvement>=.30,'Measured signed p95 must improve by at least 30%');
  for(const signed of measured){
   const b=p95(baseline.filter(x=>x.role===signed.role).map(x=>x.elapsed));
   const c=p95(candidate.filter(x=>x.role===signed.role).map(x=>x.elapsed));
   assert.ok(c<=b,'Signed p95 regressed for '+signed.role+' at '+scale+' rows');
  }
 }
 // Verify new state is observed through the same token; no cached old revision.
 const current=await rpc(actors[0].token,pairRpc,args);
 await writeState('timetracker.ot.v1',{requests:[]});
 const fresh=await rpc(actors[0].token,pairRpc,args);
 assert.notDeepEqual(fresh,current);
 assert.deepEqual(fresh,consumed(await rpc(actors[0].token,legacyRpc,legacyArgs)));
 // A foreign current workspace remains isolated even with the same valid token.
 const switched=actors[0],foreignWorkspace=randomUUID();
 // Existing workspace fixture model: disposable workspace, active membership,
 // workspace policy and relation; then use the real signed selector.
 await db.query("insert into public.workspaces(id,name) values($1,'State Pair QA Foreign')",[foreignWorkspace]);
 await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true)",[foreignWorkspace,switched.user.id]);
 await db.query("insert into private.ws01_workspace_policy(workspace_id,privacy,created_by) values($1,'closed',$2)",[foreignWorkspace,switched.user.id]);
 await db.query("insert into private.ws01_member_roles(workspace_id,user_id,relation) values($1,$2,'owner')",[foreignWorkspace,switched.user.id]);
 await db.query("insert into public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled) values($1,$2,'time-tracker','Employee',true)",[foreignWorkspace,switched.user.id]);
 await rpc(switched.token,'wm_ws01_select',{p_workspace_id:foreignWorkspace,p_expected_workspace_id:workspaceId});
 assert.equal((await rpc(switched.token,'wm_auth_access_context',{})).workspace_id,foreignWorkspace);
 await denied(switched.token);
 await rpc(switched.token,'wm_ws01_select',{p_workspace_id:workspaceId,p_expected_workspace_id:foreignWorkspace});
 // Missing and malformed selected rows retain existing backend semantics.
 await db.query("delete from public.module_state_entries where workspace_id=$1 and module_id='time-tracker' and scope='shared' and state_key='timetracker.attendance.v1'",[workspaceId]);
 assert.deepEqual(await rpc(switched.token,pairRpc,args),consumed(await rpc(switched.token,legacyRpc,legacyArgs)));
 await writeState('timetracker.attendance.v1',{version:1,records:[]});
 await db.query("update public.module_state_entries set value='malformed-json' where workspace_id=$1 and module_id='time-tracker' and scope='shared' and state_key='timetracker.attendance.v1'",[workspaceId]);
 const invalidBefore=await reply(switched.token,legacyRpc,legacyArgs),invalidAfter=await reply(switched.token,pairRpc,args);
 assert.equal(invalidAfter.status,invalidBefore.status);assert.equal(invalidAfter.body?.code,invalidBefore.body?.code);
 assert.notEqual(invalidAfter.status,200,'Invalid selected attendance must not become a valid response');
 await writeState('timetracker.attendance.v1',{version:1,records:[]});
 // Revoked module assignment and expired/revoked Auth session must not reuse data.
 const revokedRole=actors.find(a=>a.role==='Employee');
 await db.query("update public.apsyntra_workspace_module_roles set enabled=false where workspace_id=$1 and user_id=$2 and module_id='time-tracker'",[workspaceId,revokedRole.user.id]);
 await denied(revokedRole.token);
 const revokedSession=actors.find(a=>a.role==='Finance');
 await db.query('delete from auth.sessions where user_id=$1',[revokedSession.user.id]);
 await denied(revokedSession.token);
 console.log('STATE_PAIR_SIGNED_RPC_PASS all supported roles, redaction, exact results, no writes, current scope, denial and session revocation');
}
