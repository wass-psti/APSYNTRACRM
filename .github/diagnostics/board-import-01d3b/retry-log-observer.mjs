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
 log_parameter_max_length_on_error:'0',
 log_statement:'all'
};
const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
function logs(name,since){
 assert.ok([container,restContainer].includes(name),'Only exact disposable containers');
 // Merge stderr and stdout without interpolating any argument into the shell.
 // On failure do not include raw subprocess output in the assertion.
 const result=spawnSync('bash',['-c','docker logs --since "$1" "$2" 2>&1','bimp-observer',since,name],{encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024});
 assert.equal(result.status,0,'Disposable container log read failed');
 return result.stdout;
}
function records(raw){
 const out=[];
 for(const line of raw.split(/\r?\n/)){
  const m=line.match(/(?:^|\s)BIMP\[(\d+)\]\[([^\]]*)\]\s+(LOG|ERROR|FATAL|PANIC|STATEMENT|CONTEXT|DETAIL|HINT|LOCATION|WARNING|NOTICE):\s*(?:([0-9A-Z]{5}):\s*)?(.*)$/);
  if(m)out.push({pid:m[1],app:m[2],severity:m[3],code:m[4]||null,message:m[5]});
  else if(out.length)out.at(-1).message+='\n'+line;
 }
 return out;
}
const marker=(r,name)=>r.severity==='LOG'&&r.message.split('\n')[0].trim()===name;
function windowRecords(raw,begin,end){
 const all=records(raw),starts=all.flatMap((r,i)=>marker(r,begin)?[i]:[]),ends=all.flatMap((r,i)=>marker(r,end)?[i]:[]);
 assert.equal(starts.length,1,'Unique begin log marker missing or duplicated');
 assert.equal(ends.length,1,'Unique end log marker missing or duplicated');
 assert.ok(starts[0]<ends[0],'Log marker order differs');
 return all.slice(starts[0]+1,ends[0]);
}
const functionName=/\bwm_spreadsheet_attachment_save_v1\b/;
function assertConflictLog(rows){
 const attempts=rows.filter(r=>r.severity==='LOG'&&/^(?:statement:|execute\s+[^\n]*?:)\s*/i.test(r.message)&&functionName.test(r.message));
 assert.equal(attempts.length,1,'Actual SQL attachment RPC invocation must occur exactly once');
 const errors=rows.filter(r=>['ERROR','FATAL','PANIC'].includes(r.severity));
 const retries=errors.filter(r=>['40001','40P01'].includes(r.code));
 assert.equal(retries.length,0,'Retryable server failure observed during exact request window');
 const failures=errors.filter(r=>r.code==='PT409'&&r.message.split('\n')[0].trim()==='Attachment import is busy; review before retrying');
 assert.equal(failures.length,1,'Exact conflict must emit one PostgreSQL PT409');
 assert.equal(failures[0].pid,attempts[0].pid,'PT409 and actual invoking SQL backend differ');
 assert.equal(errors.filter(r=>r.pid===attempts[0].pid).length,1,'Invoking backend emitted additional errors');
 const errorStatements=rows.filter(r=>r.severity==='STATEMENT'&&r.pid===attempts[0].pid);
 if(errorStatements.length)assert.ok(errorStatements.some(r=>functionName.test(r.message)),'Error statement does not identify actual RPC');
 return {sqlInvocations:1,serverErrors:1,retryableErrors:0,sameBackend:true,backendPid:attempts[0].pid,sourceSqlstate:'PT409'};
}
function selfTest(){
 const b='BIMP_BEGIN_fixture',e='BIMP_END_fixture';
 const start='BIMP[111][observer] LOG:  00000: '+b;
 const end='BIMP[111][observer] LOG:  00000: '+e;
 const call='BIMP[222][PostgREST] LOG:  00000: execute <unnamed>: WITH pgrst_source AS (SELECT "public"."wm_spreadsheet_attachment_save_v1"($1)) SELECT * FROM pgrst_source';
 const failure='BIMP[222][PostgREST] ERROR:  PT409: Attachment import is busy; review before retrying';
 const statement='BIMP[222][PostgREST] STATEMENT: WITH pgrst_source AS (SELECT "public"."wm_spreadsheet_attachment_save_v1"($1)) SELECT * FROM pgrst_source';
 const run=items=>assertConflictLog(windowRecords([start,...items,end].join('\n'),b,e));
 assert.equal(run([call,failure,statement]).sqlInvocations,1);
 assert.equal(run([call,failure]).serverErrors,1);
 assert.throws(()=>run([call,call,failure,statement]),/exactly once/);
 assert.throws(()=>run([call,failure,failure,statement]),/one PostgreSQL PT409/);
 assert.throws(()=>run([call,'BIMP[222][PostgREST] ERROR:  40001: retry',failure,statement]),/Retryable/);
 assert.throws(()=>run([call,'BIMP[222][PostgREST] ERROR:  40P01: retry',failure,statement]),/Retryable/);
 assert.throws(()=>run([call,failure.replace('[222]','[333]'),statement]),/backend differ/);
 assert.throws(()=>run([failure,statement]),/exactly once/);
 assert.throws(()=>run([call]),/one PostgreSQL PT409/);
 assert.throws(()=>windowRecords([start,start,call,failure,end].join('\n'),b,e),/begin log marker/);
 assert.throws(()=>windowRecords([call,failure,end].join('\n'),b,e),/begin log marker/);
 assert.throws(()=>windowRecords([start,call,failure].join('\n'),b,e),/end log marker/);
 assert.throws(()=>run([call,failure,statement.replace('wm_spreadsheet_attachment_save_v1','different_rpc')]),/Error statement/);
 console.log('RETRY_LOG_OBSERVER_SELF_TEST_PASS cases=13');
}
export async function createRetryLogObserver(sql){
 assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable CI required');
 assert.equal((await sql("select current_setting('server_version_num')::integer/10000 major")).rows[0].major,17,'Disposable PG17 required');
 const inspected=spawnSync('docker',['inspect','--format','{{.Name}} {{.State.Running}}',container],{encoding:'utf8',timeout:5000});
 assert.equal(inspected.status,0,'Exact disposable container unavailable');
 assert.equal(inspected.stdout.trim(),'/'+container+' true','Wrong disposable container');
 const old=(await sql('select name,setting,sourcefile from pg_settings where name=any($1::text[])',[Object.keys(settings)])).rows;
 assert.equal(old.length,Object.keys(settings).length);
 const changed=[];
 const reload=async values=>{
  assert.equal((await sql('select pg_reload_conf() ok')).rows[0].ok,true);
  for(let attempt=0;attempt<40;attempt++){
   const current=(await sql('select name,setting from pg_settings where name=any($1::text[])',[Object.keys(values)])).rows;
   if(current.every(r=>r.setting===values[r.name])&&current.length===Object.keys(values).length)return;
   await wait(50);
  }
  assert.fail('Disposable log settings not observed after reload');
 };
 const restore=async()=>{
  // Restore the exact prior auto.conf override or remove our temporary override.
  // Always perform restoration before the held transaction is released.
  if(!changed.length)return;
  const expected={};
  for(const row of old.filter(row=>changed.includes(row.name))){
   if(row.sourcefile?.endsWith('/postgresql.auto.conf'))await sql('ALTER SYSTEM SET '+row.name+' = '+literal(row.setting));
   else await sql('ALTER SYSTEM RESET '+row.name);
   expected[row.name]=row.setting;
  }
  await reload(expected);changed.length=0;
 };
 const mark=async name=>{assert.match(name,/^BIMP_(?:BEGIN|END)_[0-9a-f]+$/);await sql("DO $bimp$ BEGIN RAISE LOG "+literal(name)+"; END $bimp$;");};
 const start=async()=>{
  const suffix=randomUUID().replaceAll('-',''),begin='BIMP_BEGIN_'+suffix,end='BIMP_END_'+suffix;
  const since=new Date(Date.now()-2000).toISOString();
  await mark(begin);
  return {since,begin,end};
 };
 const finish=async w=>{
  await mark(w.end);
  for(let attempt=0;attempt<20;attempt++){
   const raw=logs(container,w.since),all=records(raw);
   if(all.some(r=>marker(r,w.end)))return windowRecords(raw,w.begin,w.end);
   await wait(50);
  }
  assert.fail('Disposable end marker not captured in bounded log cursor');
 };
 try{
  for(const [key,value] of Object.entries(settings)){await sql('ALTER SYSTEM SET '+key+' = '+literal(value));changed.push(key);}
  await reload(settings);
  // Exact real PostgreSQL logging preflight: prove the ERROR/SQLSTATE once,
  // using only a disposable synthetic marker (never print the raw log).
  const sentinel='BIMP_SENTINEL_'+randomUUID().replaceAll('-',''),w=await start();
  try{await sql("DO $bimp$ BEGIN RAISE EXCEPTION "+literal(sentinel)+" USING ERRCODE='PT409'; END $bimp$;");assert.fail('Expected sentinel PostgreSQL PT409');}
  catch(e){assert.equal(e.code,'PT409','Sentinel did not raise PostgreSQL PT409');}
  const r=await finish(w);
  assert.equal(r.filter(x=>x.severity==='ERROR'&&x.code==='PT409'&&x.message.split('\n')[0].trim()===sentinel).length,1,'Sentinel exact error not captured once');
  assert.equal(r.filter(x=>x.severity==='ERROR').length,1,'Sentinel log window has additional errors');
  console.log('DISPOSABLE_PG_ERROR_LOG_SENTINEL_PASS');
  return {start,finish,assertConflictLog,restore,restCount:(since)=>{
   // The logger can be disabled by the image. An absent server access log is
   // reported explicitly, not used to infer a missing HTTP request.
   const lines=logs(restContainer,since).split(/\r?\n/).filter(line=>/POST[^\n]*\/rpc\/wm_spreadsheet_attachment_save_v1(?:[?\s"']|$)/.test(line));
   if(lines.length){assert.equal(lines.length,1,'Additional PostgREST HTTP access log entries');assert.match(lines[0],/\b409\b/,'PostgREST access log status differs');}
   return lines.length||null;
  }};
 }catch(e){await restore();throw e;}
}
if(process.argv.includes('--self-test'))selfTest();
