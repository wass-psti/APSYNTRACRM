// Disposable Stage-G only. Never print raw database/access log contents.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const container='supabase_db_cp-tt-crm-02a8-replay';
const restContainer='supabase_rest_cp-tt-crm-02a8-replay';
const settings={
 log_line_prefix:'BIMP[%p][%a] ',
 log_error_verbosity:'verbose',
 log_min_error_statement:'error',
 log_min_messages:'warning',
 log_parameter_max_length:'0',
 log_parameter_max_length_on_error:'0'
};
const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
function logs(name,since,timeoutMs=10000){
 assert.ok([container,restContainer].includes(name),'Only exact disposable containers');
 // Merge stderr and stdout without interpolating any argument into the shell.
 // On failure do not include raw subprocess output in the assertion.
 const result=spawnSync('bash',['-c','docker logs --timestamps --since "$1" "$2" 2>&1','bimp-observer',since,name],{encoding:'utf8',timeout:Math.max(1,timeoutMs),maxBuffer:8*1024*1024});
 assert.equal(result.status,0,'Disposable container log read failed');
 return result.stdout;
}
function records(raw){
 const out=[];
 for(const line of raw.split(/\r?\n/)){
  const m=line.match(/(?:^|\s)BIMP\[(\d+)\]\[([^\]]*)\]\s+(LOG|ERROR|FATAL|PANIC|STATEMENT|CONTEXT|DETAIL|HINT|LOCATION|WARNING|NOTICE):\s*(?:([0-9A-Z]{5}):\s*)?(.*)$/);
  if(m)out.push({pid:m[1],app:m[2],severity:m[3],code:m[4]||null,message:m[5],timestamp:line.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z)\s+/)?.[1]||null});
  else if(out.length)out.at(-1).message+='\n'+line;
 }
 return out;
}
const marker=(r,name)=>r.severity==='LOG'&&r.message.split('\n')[0].trim()===name;
function windowRecords(raw,begin,end,expectedPid=null){
 const all=records(raw),starts=all.flatMap((r,i)=>marker(r,begin)?[i]:[]),ends=all.flatMap((r,i)=>marker(r,end)?[i]:[]);
 assert.equal(starts.length,1,'Unique begin log marker missing or duplicated');
 assert.equal(ends.length,1,'Unique end log marker missing or duplicated');
 assert.ok(starts[0]<ends[0],'Log marker order differs');
 if(expectedPid!==null){
  const a=all[starts[0]],b=all[ends[0]];
  assert.equal(a.pid,expectedPid,'Begin marker backend differs');
  assert.equal(b.pid,expectedPid,'End marker backend differs');
  assert.ok(a.timestamp&&b.timestamp,'Docker marker timestamps missing');
  assert.ok(Date.parse(a.timestamp)<=Date.parse(b.timestamp),'Docker marker timestamps reversed');
 }
 return all.slice(starts[0]+1,ends[0]);
}
// Unix epoch seconds, deliberately rounded down with a small fixed lookback.
// A unique random marker and same-backend check, not the coarse timestamp,
// delimit the actual observed request. No raw log lines leave this module.
const cursorSeconds=now=>Math.floor(now/1000)-10;
function markerEvidence(raw,name,pid,since){
 const lines=raw.split(/\r?\n/).filter(line=>line.includes(name));
 const timestamps=lines.map(line=>line.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z)\s+/)?.[1]).filter(Boolean);
 const exact=records(raw).filter(r=>marker(r,name));
 const evidence={rawContainingMarkerLines:lines.length,rawTimestampedLines:timestamps.length,exactMarkerRecords:exact.length,
  exactBackendRecords:exact.filter(r=>r.pid===pid).length,exactTimestampedRecords:exact.filter(r=>r.timestamp&&Number.isFinite(Date.parse(r.timestamp))).length};
 assert.ok(exact.length<=1,'Duplicate exact marker: '+JSON.stringify(evidence));
 if(!exact.length)return {evidence,found:false};
 const match=exact[0];
 assert.equal(match.pid,pid,'Marker emitted by wrong backend: '+JSON.stringify(evidence));
 assert.ok(match.timestamp&&Number.isFinite(Date.parse(match.timestamp)),'Exact marker Docker UTC timestamp missing: '+JSON.stringify(evidence));
 assert.ok(Date.parse(match.timestamp)>=since*1000,'Marker outside bounded Docker cursor: '+JSON.stringify(evidence));
 return {evidence,found:true,timestamp:match.timestamp,pid:match.pid};
}
// Poll actual Docker log visibility after one SQL marker only. Once found,
// re-read once after a short settle to detect duplicated exact marker lines.
async function pollMarker(load,name,pid,since,{timeoutMs=6000,delay=wait,settleMs=150,pollMs=100}={}){
 const until=performance.now()+timeoutMs;let last=null,attempts=0,firstFound=null;
 do{
  const remaining=Math.max(1,Math.floor(until-performance.now()));
  const raw=load(remaining);attempts++;
  last=markerEvidence(raw,name,pid,since);
  if(last.found){
   if(firstFound){
    assert.equal(last.timestamp,firstFound.timestamp,'Marker timestamp changed between captures');
    return {raw,attempts,...last};
   }
   firstFound=last;
   if(performance.now()+settleMs>=until)break;
   await delay(settleMs);
  }else{
   if(firstFound)assert.fail('Previously observed exact marker disappeared from cursor');
   if(performance.now()+pollMs>=until)break;
   await delay(pollMs);
  }
 }while(performance.now()<until);
 assert.fail('Disposable marker not captured and confirmed in bounded Docker cursor: '+JSON.stringify({phase:name.startsWith('BIMP_BEGIN_')?'begin':'end',attempts,...last?.evidence}));
}
function assertConflictLog(rows,{rpcName='wm_spreadsheet_attachment_save_v1',message='Attachment import is busy; review before retrying'}={}){
 assert.match(rpcName,/^[a-z][a-z0-9_]*$/);const functionName=new RegExp('\\b'+rpcName+'\\b');
 const attempts=rows.filter(r=>r.severity==='LOG'&&/^(?:statement:|execute\s+[^\n]*?:)\s*/i.test(r.message)&&functionName.test(r.message));
 assert.ok(attempts.length<=1,'Actual SQL RPC invocation logged repeatedly');
 const errors=rows.filter(r=>['ERROR','FATAL','PANIC'].includes(r.severity));
 assert.equal(errors.filter(r=>['40001','40P01'].includes(r.code)).length,0,'Retryable server failure observed during exact request window');
 const failures=errors.filter(r=>r.code==='PT409'&&r.message.split('\n')[0].trim()===message);
 assert.equal(failures.length,1,'Exact conflict must emit one PostgreSQL PT409');
 const statements=rows.filter(r=>r.severity==='STATEMENT'&&functionName.test(r.message));
 assert.equal(statements.length,1,'Exactly one actual failed RPC statement must be logged');
 assert.equal(statements[0].pid,failures[0].pid,'PT409 and actual failed statement backend differ');
 if(attempts.length)assert.equal(attempts[0].pid,failures[0].pid,'Logged invocation and PT409 backend differ');
 assert.equal(errors.filter(r=>r.pid===failures[0].pid).length,1,'Invoking backend emitted additional errors');
 // The HTTP result is 409. A successful earlier retry would have ended
 // that request; prior failed serial/deadlock attempts must appear as
 // verbose ERROR statements. Do not claim a total invocation log when the
 // runtime's established log_statement mode doesn't emit every query.
 return {failedRpcStatements:1,serverErrors:1,retryableErrors:0,sameBackend:true,backendPid:failures[0].pid,sourceSqlstate:'PT409',loggedInvocations:attempts.length||null};
}
async function selfTest(){
 const b='BIMP_BEGIN_fixture',e='BIMP_END_fixture';
 const start='BIMP[111][observer] LOG:  00000: '+b;
 const end='BIMP[111][observer] LOG:  00000: '+e;
 const call='BIMP[222][PostgREST] LOG:  00000: execute <unnamed>: WITH pgrst_source AS (SELECT "public"."wm_spreadsheet_attachment_save_v1"($1)) SELECT * FROM pgrst_source';
 const failure='BIMP[222][PostgREST] ERROR:  PT409: Attachment import is busy; review before retrying';
 const statement='BIMP[222][PostgREST] STATEMENT: WITH pgrst_source AS (SELECT "public"."wm_spreadsheet_attachment_save_v1"($1)) SELECT * FROM pgrst_source';
 const run=items=>assertConflictLog(windowRecords([start,...items,end].join('\n'),b,e));
 assert.equal(run([call,failure,statement]).loggedInvocations,1);
 assert.equal(run([failure,statement]).loggedInvocations,null);
 assert.equal(assertConflictLog(windowRecords([call,failure,start,call,failure,statement,end,call,failure].join('\n'),b,e)).failedRpcStatements,1);
 assert.throws(()=>run([call,call,failure,statement]),/logged repeatedly/);
 assert.throws(()=>run([call,failure,failure,statement]),/one PostgreSQL PT409/);
 assert.throws(()=>run([call,failure,statement,statement]),/one actual failed RPC/);
 assert.throws(()=>run([call,'BIMP[222][PostgREST] ERROR:  40001: retry',failure,statement]),/Retryable/);
 assert.throws(()=>run([call,'BIMP[222][PostgREST] ERROR:  40P01: retry',failure,statement]),/Retryable/);
 assert.throws(()=>run([call,failure.replace('[222]','[333]'),statement]),/backend differ/);
 assert.throws(()=>run([call.replace('[222]','[333]'),failure,statement]),/backend differ/);
 assert.throws(()=>run([failure]),/one actual failed RPC/);
 assert.throws(()=>run([call]),/one PostgreSQL PT409/);
 assert.throws(()=>windowRecords([start,start,call,failure,end].join('\n'),b,e),/begin log marker/);
 assert.throws(()=>windowRecords([call,failure,end].join('\n'),b,e),/begin log marker/);
 assert.throws(()=>windowRecords([start,call,failure].join('\n'),b,e),/end log marker/);
 assert.throws(()=>windowRecords([start,call,failure,end,end].join('\n'),b,e),/end log marker/);
 assert.throws(()=>run([call,failure,statement.replace('wm_spreadsheet_attachment_save_v1','different_rpc')]),/one actual failed RPC/);
 const stamp='2027-01-01T15:35:28.123456789Z ',stamp2='2027-01-01T15:35:28.223456789Z ';
 const since=cursorSeconds(Date.parse(stamp.trim()));assert.equal(since,Math.floor(Date.parse(stamp.trim())/1000)-10);
 assert.deepEqual(markerEvidence(stamp+start,b,'111',since).evidence,{rawContainingMarkerLines:1,rawTimestampedLines:1,exactMarkerRecords:1,exactBackendRecords:1,exactTimestampedRecords:1});
 assert.equal(markerEvidence(stamp+'unparsed '+b,b,'111',since).found,false);
 assert.throws(()=>markerEvidence(stamp+start,b,'222',since),/wrong backend/);
 assert.throws(()=>markerEvidence(start,b,'111',since),/timestamp missing/);
 assert.throws(()=>markerEvidence(stamp+start,b,'111',since+30),/outside bounded/);
 assert.throws(()=>markerEvidence(stamp+start+'\n'+stamp+start,b,'111',since),/Duplicate exact/);
 assert.deepEqual(windowRecords(stamp+start+'\n'+stamp+failure+'\n'+stamp2+end,b,e,'111').map(r=>r.code),['PT409']);
 assert.throws(()=>windowRecords(stamp2+start+'\n'+stamp+end,b,e,'111'),/timestamps reversed/);
 assert.throws(()=>windowRecords(stamp+start+'\n'+stamp2+end.replace('[111]','[999]'),b,e,'111'),/End marker backend differs/);
 let i=0;const delayed=await pollMarker(()=>['',stamp+'unparsed '+b,stamp+start,stamp+start][i++]||'',b,'111',since,{delay:async()=>{},timeoutMs:1000});
 assert.equal(delayed.attempts,4);assert.equal(delayed.pid,'111');
 i=0;await assert.rejects(()=>pollMarker(()=>[stamp+start,stamp+start+'\n'+stamp+start][i++]||'',b,'111',since,{delay:async()=>{},timeoutMs:1000}),/Duplicate exact/);
 i=0;await assert.rejects(()=>pollMarker(()=>[stamp+start,''][i++]||'',b,'111',since,{delay:async()=>{},timeoutMs:1000}),/disappeared/);
 console.log('RETRY_LOG_OBSERVER_SELF_TEST_PASS cases=30');
}
export async function createRetryLogObserver(sql){
 assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable CI required');
 // The repository's established Project Leads full-replay uses this exact
 // local container administrative route for ALTER SYSTEM (run 53141198443).
 // postgres remains ordinary non-superuser; never grant it an extra right.
 const inspected=spawnSync('docker',['inspect','--format','{{.Name}} {{.State.Running}} {{.Config.Image}}',container],{encoding:'utf8',timeout:5000});
 assert.equal(inspected.status,0,'Exact disposable container unavailable');
 assert.match(inspected.stdout.trim(),/^\/supabase_db_cp-tt-crm-02a8-replay true (?:[^\s]+\/)?supabase\/postgres:17\.11\.0\.004$/,'Wrong disposable container or image');
 const admin=query=>{
  // Exact pre-existing local Unix-socket connection. No password prompt,
  // credential inspection, setting of roles, or network endpoint.
  const result=spawnSync('docker',['exec',container,'psql','-X','-w','-U','supabase_admin','-d','postgres','-v','ON_ERROR_STOP=1','-Atqc',query],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024});
  assert.equal(result.status,0,'Exact disposable admin operation failed');
  return result.stdout.trim();
 };
 const identitySql=`select jsonb_build_object('role',current_user,'superuser',(select rolsuper from pg_roles where rolname=current_user),
  'socket_local',inet_server_addr() is null,'db',current_database(),'postmaster',extract(epoch from pg_postmaster_start_time())::text,
  'version',current_setting('server_version_num'),'canAlterLogging',has_parameter_privilege(current_user,'log_line_prefix','ALTER SYSTEM')) identity`;
 const ordinary=(await sql(identitySql)).rows[0].identity;
 const privileged=JSON.parse(admin(identitySql));
 assert.equal(ordinary.role,'postgres');assert.equal(ordinary.superuser,false);assert.equal(ordinary.canAlterLogging,false);
 assert.equal(privileged.role,'supabase_admin');assert.equal(privileged.superuser,true);assert.equal(privileged.canAlterLogging,true);
 assert.equal(privileged.socket_local,true);assert.equal(privileged.db,'postgres');assert.equal(privileged.db,ordinary.db);
 assert.equal(privileged.postmaster,ordinary.postmaster,'Ordinary and admin connections must be same disposable postmaster');
 assert.equal(privileged.version,ordinary.version);assert.ok(privileged.version.startsWith('17'));
 const readSettings=()=>JSON.parse(admin("select coalesce(jsonb_agg(jsonb_build_object('name',name,'setting',setting,'source',source,'sourcefile',sourcefile) order by name),'[]'::jsonb) from pg_settings where name in ("+Object.keys(settings).map(literal).join(',')+")"));
 const old=readSettings();assert.equal(old.length,Object.keys(settings).length);
 const readOrdinary=async()=> (await sql('select name,setting,source from pg_settings where name=any($1::text[]) order by name',[Object.keys(settings)])).rows;
 const ordinaryOld=await readOrdinary();
 const readFileSettings=()=>JSON.parse(admin("select coalesce(jsonb_agg(jsonb_build_object('name',name,'setting',setting,'sourcefile',sourcefile,'applied',applied,'error',error) order by name,seqno),'[]'::jsonb) from pg_file_settings where name in ("+Object.keys(settings).map(literal).join(',')+")"));
 const fileOld=readFileSettings();
 const roleSettings=JSON.parse(admin("select coalesce(jsonb_agg(jsonb_build_object('role',r.rolname,'setting',v) order by r.rolname,v),'[]'::jsonb) from pg_db_role_setting s join pg_roles r on r.oid=s.setrole cross join lateral unnest(s.setconfig) v where r.rolname in ('supabase_admin','authenticator','authenticated','anon','postgres') and split_part(v,'=',1) in ('log_statement','log_error_verbosity','log_min_error_statement','log_parameter_max_length','log_parameter_max_length_on_error')"));
 console.log('DISPOSABLE_LOG_ROLE_SETTINGS',JSON.stringify(roleSettings));
 const routing=JSON.parse(admin("select jsonb_build_object('logging_collector',current_setting('logging_collector'),'log_destination',current_setting('log_destination'))"));
 assert.equal(routing.logging_collector,'off','Disposable Docker stderr logging required; logging collector is active');
 assert.ok(routing.log_destination.split(',').map(s=>s.trim()).includes('stderr'),'Disposable stderr logging destination missing');
 const changed=[];
 const safeDiff=(rows,expected)=>Object.entries(expected).flatMap(([name,setting])=>{
  const actual=rows.find(r=>r.name===name);
  return actual?.setting===setting?[]:[{name,expected:setting,actual:actual?.setting??null,source:actual?.source??null}];
 });
 const reload=async values=>{
  assert.equal(admin('SELECT pg_reload_conf()'),'t');
  const until=performance.now()+6000;let diff;
  do{
   const current=readSettings();diff=safeDiff(current,values);
   if(!diff.length){
    // Ordinary pg_settings may hide superuser-only parameters or retain a
    // session override. Admin-side fresh sessions are authoritative.
    const ordinaryVisible=(await sql('select name,setting,source from pg_settings where name=any($1::text[])',[Object.keys(values)])).rows;
    console.log('DISPOSABLE_ADMIN_RELOAD_PASS',JSON.stringify({settings:Object.keys(values).length,ordinaryVisible:ordinaryVisible.length,ordinaryDiff:safeDiff(ordinaryVisible,values)}));
    return;
   }
   await wait(100);
  }while(performance.now()<until);
  assert.fail('Disposable admin settings reload mismatch: '+JSON.stringify(diff));
 };
 const restore=async()=>{
  // Restore exact prior auto.conf overrides (or remove only our new ones).
  if(!changed.length)return;
  const expected={};
  for(const row of old.filter(row=>changed.includes(row.name))){
   if(row.sourcefile?.endsWith('/postgresql.auto.conf'))admin('ALTER SYSTEM SET '+row.name+' = '+literal(row.setting));
   else admin('ALTER SYSTEM RESET '+row.name);
   expected[row.name]=row.setting;
  }
  await reload(expected);
  const restored=readSettings();assert.ok(JSON.stringify(restored)===JSON.stringify(old),'Disposable logging source/value restoration differs: '+JSON.stringify(restored.filter((r,i)=>JSON.stringify(r)!==JSON.stringify(old[i])).map(r=>({name:r.name,setting:r.setting,source:r.source}))));
  assert.deepEqual(await readOrdinary(),ordinaryOld,'Ordinary connection logging settings not restored');
  assert.deepEqual(readFileSettings(),fileOld,'Underlying file settings not restored');
  changed.length=0;
  console.log('DISPOSABLE_LOG_SETTINGS_RESTORED_PASS');
 };
 const defaultSentinel='BIMP_DEFAULT_SENTINEL_'+randomUUID().replaceAll('-','');
 const defaultSince=new Date(Date.now()-2000).toISOString();
 try{await sql("DO $bimp$ BEGIN RAISE EXCEPTION "+literal(defaultSentinel)+" USING ERRCODE='PT409'; END $bimp$;");assert.fail('Expected default PostgreSQL PT409 sentinel');}
 catch(e){assert.equal(e.code,'PT409','Default sentinel did not raise PostgreSQL PT409');}
 let defaultErrors=[];
 for(let attempt=0;attempt<10;attempt++){
  defaultErrors=logs(container,defaultSince).split(/\r?\n/).filter(line=>/ERROR:\s*/.test(line)&&line.includes(defaultSentinel));
  if(defaultErrors.length)break;
  await wait(50);
 }
 assert.ok(defaultErrors.length<=1,'Default sentinel error duplicated');
 const defaultExact=old.every(row=>row.setting===settings[row.name]);
 console.log('DISPOSABLE_DEFAULT_LOG_PREFLIGHT',JSON.stringify({ordinaryNonSuperuser:true,ordinaryAlterDenied:true,adminSocketLocal:true,samePostmaster:true,adminExistingSuperuser:true,defaultErrorCount:defaultErrors.length,defaultSqlstate:defaultErrors.some(line=>/\bPT409\b/.test(line)),defaultExactLogging:defaultExact,defaultStatementMode:admin('show log_statement'),defaultErrorVerbosity:old.find(row=>row.name==='log_error_verbosity').setting,loggingCollector:routing.logging_collector,logDestination:routing.log_destination}));
 if(defaultExact)assert.equal(defaultErrors.length,1,'Exact default logging failed sentinel');
 const mark=async name=>{
  assert.match(name,/^BIMP_(?:BEGIN|END)_[0-9a-f]+$/);
  const state=(await sql("select pg_backend_pid()::text pid,current_setting('log_line_prefix') prefix,current_setting('log_min_messages') min_messages,current_setting('log_error_verbosity') verbosity,clock_timestamp()::text db_time")).rows[0];
  assert.equal(state.prefix,settings.log_line_prefix);assert.equal(state.min_messages,settings.log_min_messages);assert.equal(state.verbosity,settings.log_error_verbosity);
  await sql("DO $bimp$ BEGIN RAISE LOG "+literal(name)+"; END $bimp$;");
  // Same persistent pg.Client backend, verified before and after one marker.
  assert.equal((await sql('select pg_backend_pid()::text pid')).rows[0].pid,state.pid);
  console.log('DISPOSABLE_MARKER_SQL_EMITTED',JSON.stringify({phase:name.startsWith('BIMP_BEGIN_')?'begin':'end',pid:state.pid,dbTime:state.db_time,hostTime:new Date().toISOString(),minimum:state.min_messages,verbosity:state.verbosity}));
  return state.pid;
 };
 const start=async()=>{
  const suffix=randomUUID().replaceAll('-',''),begin='BIMP_BEGIN_'+suffix,end='BIMP_END_'+suffix;
  const since=cursorSeconds(Date.now()),pid=await mark(begin);
  const seen=await pollMarker(timeout=>logs(container,String(since),timeout),begin,pid,since);
  console.log('DISPOSABLE_BEGIN_MARKER_CAPTURED',JSON.stringify({pid,utc:seen.timestamp,attempts:seen.attempts,...seen.evidence}));
  return {since,begin,end,pid};
 };
 const finish=async w=>{
  assert.equal(await mark(w.end),w.pid,'Marker source backend changed');
  const seen=await pollMarker(timeout=>logs(container,String(w.since),timeout),w.end,w.pid,w.since);
  console.log('DISPOSABLE_END_MARKER_CAPTURED',JSON.stringify({pid:w.pid,utc:seen.timestamp,attempts:seen.attempts,...seen.evidence}));
  return windowRecords(seen.raw,w.begin,w.end,w.pid);
 };
 try{
  for(const [key,value] of Object.entries(settings)){const prior=old.find(row=>row.name===key);if(prior.setting!==value){assert.notEqual(prior.source,'command line','Disposable startup overrides logging setting '+key);admin('ALTER SYSTEM SET '+key+' = '+literal(value));changed.push(key);}}
  if(changed.length){await reload(settings);const file=readFileSettings();for(const key of changed)assert.ok(file.some(r=>r.name===key&&r.setting===settings[key]&&r.applied&&r.error===null),'Underlying applied log setting missing '+key);}
  // Exact real PostgreSQL logging preflight: prove the ERROR/SQLSTATE once,
  // using only a disposable synthetic marker (never print the raw log).
  const sentinel='BIMP_SENTINEL_'+randomUUID().replaceAll('-',''),w=await start();
  try{await sql("DO $bimp$ BEGIN RAISE EXCEPTION "+literal(sentinel)+" USING ERRCODE='PT409'; END $bimp$;");assert.fail('Expected sentinel PostgreSQL PT409');}
  catch(e){assert.equal(e.code,'PT409','Sentinel did not raise PostgreSQL PT409');}
  const r=await finish(w);
  assert.equal(r.filter(x=>x.severity==='ERROR'&&x.code==='PT409'&&x.message.split('\n')[0].trim()===sentinel).length,1,'Sentinel exact error not captured once');
  assert.equal(r.filter(x=>x.severity==='ERROR').length,1,'Sentinel log window has additional errors');
  console.log('DISPOSABLE_PG_ERROR_LOG_SENTINEL_PASS');
  return {start,finish,assertConflictLog,restore,restCount:(since,rpcName='wm_spreadsheet_attachment_save_v1')=>{
   // The logger can be disabled by the image. An absent server access log is
   // reported explicitly, not used to infer a missing HTTP request.
   assert.match(rpcName,/^[a-z][a-z0-9_]*$/);const route=new RegExp('POST[^\\n]*\\/rpc\\/'+rpcName+'(?:[?\\s"\']|$)');
   const lines=logs(restContainer,since).split(/\r?\n/).filter(line=>route.test(line));
   if(lines.length){assert.equal(lines.length,1,'Additional PostgREST HTTP access log entries');assert.match(lines[0],/\b409\b/,'PostgREST access log status differs');}
   return lines.length||null;
  }};
 }catch(e){try{await restore();}catch(restoreError){throw new AggregateError([e,restoreError],'Disposable observer original failure and restoration failure');}throw e;}
}
if(process.argv.includes('--self-test'))await selfTest();
